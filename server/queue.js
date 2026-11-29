require('dotenv').config();
const { Queue, Worker } = require('bullmq');
const dockerService = require('./buildpack/dockerService');
const pool = require('./db');
const fsPromises = require('fs').promises;
const { BuildLogger } = require('./logging/logEngine');

const connection = {
  host: process.env.REDIS_HOST || '127.0.0.1',
  port: Number(process.env.REDIS_PORT) || 6379,
  maxRetriesPerRequest: null
};

const deployQueue = new Queue('deployments', { connection });

const deployWorker = new Worker('deployments', async job => {
  const { botId, deploymentId, userId, appName, githubUrl, envVars, filePath } = job.data;

  // 1. Instantiate the logger for this specific deployment
  const logger = new BuildLogger(deploymentId);

  const failDeployment = async (message) => {
    await pool.query(
      "UPDATE deployments SET status='failed', error=$2, finished_at=NOW() WHERE id=$1",
      [deploymentId, String(message || 'Deployment failed').slice(0, 1000)]
    );
  };

  try {
     // Immediately mark as building when worker claims job
     await pool.query("UPDATE deployments SET status='building', started_at=NOW() WHERE id=$1", [deploymentId]);

     let zipBuffer = null;
     if (filePath) {
        zipBuffer = await fsPromises.readFile(filePath);
        // Clean up temp file immediately after reading into RAM
        await fsPromises.unlink(filePath).catch(() => {});
     }
     
     logger.info(`[Worker] Starting deployment job for deployment ID: ${deploymentId}`);
     
     // Pass the logger into the orchestration service
     const result = await dockerService.deployBot({ userId, appName, githubUrl, envVars, deploymentId }, zipBuffer, logger);
     
     if (result.success) {
         logger.info(`[Worker] Success! Updating DB for deployment ID: ${deploymentId}`);
         const client = await pool.connect();
         try {
             await client.query('BEGIN');
             await client.query(
                 "UPDATE deployments SET status='succeeded', finished_at=NOW() WHERE id=$1",
                 [deploymentId]
             );
             await client.query(
                 "UPDATE bots SET status='running', container_id=$2, runtime=$3, current_deployment_id=$1 WHERE id=$4",
                 [deploymentId, result.containerId, result.ctx.language, botId]
             );
             await client.query('COMMIT');
         } catch (err) {
             try {
                 await client.query('ROLLBACK');
             } catch (rollbackErr) {
                 console.error(rollbackErr);
             }
             throw err;
         } finally {
             client.release();
         }
     } else {
         logger.error(`[Worker] Deployment Failed for deployment ID: ${deploymentId} - ${result.error}`);
         await failDeployment(result.error);
     }
  } catch (err) {
     logger.error(`[Worker] Unhandled Error for deployment ID: ${deploymentId}: ${err.message}`);
     await failDeployment(err.message);
  } finally {
     if (filePath) {
        await fsPromises.unlink(filePath).catch(() => {});
     }
     // Ensure the file descriptor is safely released regardless of success or failure
     logger.close();
  }
}, { connection, concurrency: 2 });

deployWorker.on('error', err => {
  console.error('[Worker] Redis/Worker error:', err.message);
});

deployWorker.on('failed', async (job, err) => {
  if (!job) return;
  const { deploymentId } = job.data || {};
  if (!deploymentId) return;
  try {
    await pool.query(
      "UPDATE deployments SET status='failed', error=$2, finished_at=NOW() WHERE id=$1 AND status IN ('queued', 'building')",
      [deploymentId, String(err?.message || 'Deployment job failed').slice(0, 1000)]
    );
  } catch (dbErr) {
    console.error(`[Worker] Failed to update deployment ${deploymentId} status on job failure:`, dbErr.message);
  }
});

deployQueue.on('error', err => {
  console.error('[Queue] Redis/Queue error:', err.message);
});

module.exports = { deployQueue, deployWorker };
