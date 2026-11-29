const fsPromises = require("fs").promises;
const path = require("path");
const Docker = require('dockerode');
const { execFile } = require("child_process");
const util = require("util");
const execFilePromise = util.promisify(execFile);
const { isValidAppName, checkZipEntries } = require("../utils/validators");

class BuildContext {
  constructor(userId, appName, githubUrl = null, envVars = {}, deploymentId) {
    if (!isValidAppName(appName)) {
      throw new Error("Invalid appName");
    }
    if (!/^[A-Za-z0-9_-]+$/.test(String(userId))) {
      throw new Error("Invalid userId");
    }
    if (!/^\d+$/.test(String(deploymentId))) {
      throw new Error("Invalid deploymentId");
    }

    this.userId = userId;
    this.appName = appName;
    this.githubUrl = githubUrl;
    this.envVars = envVars;
    this.deploymentId = String(deploymentId);

    this.appId = `${userId}-${appName}`;
    this.appDir = path.join(
      process.env.BASE_DIR || path.join(__dirname, '../../'), "users", userId, appName
    );

    const usersRoot = path.resolve(process.env.BASE_DIR || path.join(__dirname, '../../'), "users");
    if (!path.resolve(this.appDir).startsWith(usersRoot + path.sep)) {
      throw new Error("Invalid app directory");
    }

    this.workDir = path.join(this.appDir, 'releases', this.deploymentId);
    if (!path.resolve(this.workDir).startsWith(path.resolve(this.appDir) + path.sep)) {
      throw new Error("Invalid work directory");
    }

    this.language = null;
    this.runtimeVersion = null;
    this.baseImage = null;
    this.installCmd = null;

    this.entrypoint = null;
    this.runCmd = null;

    this.containerName = `user-${this.appId}-app`;
    this.tmpContainerName = `${this.containerName}-new-${this.deploymentId}`;
    this.imageRepo = `user-${this.appId}-image`;
    this.fullImage = `${this.imageRepo}:latest`;
  }
}

async function prepareSource(ctx, zipBuffer, logger) {
  // Always ensure the release directory's parent exists before writing into it.
  await fsPromises.mkdir(path.dirname(ctx.workDir), { recursive: true });

  if (ctx.githubUrl) {
    logger.info(`Cloning ${ctx.githubUrl} into ${ctx.workDir}...`);
    // Ensure parent dir exists
    await fsPromises.mkdir(path.dirname(ctx.workDir), { recursive: true });
    // Remove if exists
    try {
      await fsPromises.rm(ctx.workDir, { recursive: true, force: true });
    } catch (e) { }
    await execFilePromise('git', ['clone', '--depth', '1', '--', ctx.githubUrl, ctx.workDir], {
      timeout: 120000,
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0' }
    });
  } else if (zipBuffer) {
    logger.info(`Extracting uploaded ZIP to ${ctx.workDir}...`);
    await fsPromises.mkdir(ctx.workDir, { recursive: true });
    try {
      await fsPromises.rm(ctx.workDir, { recursive: true, force: true });
    } catch (e) { }
    await fsPromises.mkdir(ctx.workDir, { recursive: true });
    
    const AdmZip = require("adm-zip");
    const zip = new AdmZip(zipBuffer);
    const zipCheck = checkZipEntries(zip.getEntries());
    if (!zipCheck.ok) {
      throw new Error(zipCheck.error);
    }
    zip.extractAllTo(ctx.workDir, true);
    
    // Automatically detect and fix nested folder zips
    const extractedItems = await fsPromises.readdir(ctx.workDir);
    if (extractedItems.length === 1) {
      const nestedPath = path.join(ctx.workDir, extractedItems[0]);
      const stat = await fsPromises.stat(nestedPath);
      if (stat.isDirectory()) {
        logger.info(`Detected nested folder '${extractedItems[0]}'. Unwrapping...`);
        const nestedItems = await fsPromises.readdir(nestedPath);
        for (const item of nestedItems) {
          await fsPromises.rename(path.join(nestedPath, item), path.join(ctx.workDir, item));
        }
        await fsPromises.rmdir(nestedPath);
      }
    }
  } else {
    // If not github and no zip, we assume the code is already placed in ctx.workDir
    // Just ensure it exists
    await fsPromises.mkdir(ctx.workDir, { recursive: true });
  }
}

async function detectRuntime(ctx, logger) {
  logger.info("Detecting runtime...");
  const files = await fsPromises.readdir(ctx.workDir);

  if (files.includes("Worker")) {
    try {
      const workerData = await fsPromises.readFile(path.join(ctx.workDir, "Worker"), "utf-8");
      const lines = workerData.split('\n');
      for (const line of lines) {
        if (line.trim().startsWith('entrypoint:')) {
          ctx.entrypoint = line.split('entrypoint:')[1].trim();
          logger.info(`Parsed entrypoint from Worker file: ${ctx.entrypoint}`);
          break;
        }
      }
    } catch (e) {
      logger.error(`Error reading Worker file: ${e.message}`);
    }
  }

  if (files.includes("requirements.txt")) {
    ctx.language = "python";
    let version = "3.11";
    try {
      const data = await fsPromises.readFile(path.join(ctx.workDir, "runtime.txt"), "utf-8");
      if (data.startsWith("Python")) {
        version = data.replace("Python", "").trim();
      }
    } catch (e) { }

    ctx.runtimeVersion = version;
    ctx.baseImage = `python:${version}-slim`;
    ctx.installCmd = ['pip', 'install', '--no-cache-dir', '-r', 'requirements.txt'];

    if (!ctx.entrypoint) {
      if (files.includes("main.py")) ctx.entrypoint = "main.py";
      else if (files.includes("app.py")) ctx.entrypoint = "app.py";
      else if (files.includes("bot.py")) ctx.entrypoint = "bot.py";
      else ctx.entrypoint = "main.py"; // fallback
    }

    if (!ctx.runCmd) {
      ctx.runCmd = ["python", ctx.entrypoint];
    }
    logger.info(`Detected Python ${version}`);
    return ctx;
  }

  if (files.includes("package.json")) {
    ctx.language = "node";
    let version = "18";
    try {
      const data = await fsPromises.readFile(path.join(ctx.workDir, "runtime.txt"), "utf-8");
      if (data.startsWith("v")) {
        version = data.replace("v", "").trim();
      }
    } catch (e) { }

    ctx.runtimeVersion = version;
    ctx.baseImage = `node:${version}-alpine`;
    ctx.installCmd = ['npm', 'install'];

    try {
      const pkgData = await fsPromises.readFile(path.join(ctx.workDir, "package.json"), "utf-8");
      const pkg = JSON.parse(pkgData);

      if (!ctx.entrypoint) {
        if (pkg.scripts && pkg.scripts.start && pkg.scripts.start !== "echo \"Error: no test specified\" && exit 1") {
          ctx.runCmd = ['npm', 'start'];
        } else {
          ctx.entrypoint = pkg.main || "index.js";
        }
      }
    } catch {
      if (!ctx.entrypoint) {
        ctx.entrypoint = "index.js";
      }
    }

    if (!ctx.runCmd) {
      ctx.runCmd = ["node", ctx.entrypoint];
    }

    logger.info(`Detected Node ${version}`);
    return ctx;
  }

  throw new Error("No supported runtime detected! Ensure package.json or requirements.txt exists.");
}

const HEALTH_WAIT_MS = 8000;

function stripDockerLogHeaders(buffer) {
  let offset = 0;
  let output = "";
  while (offset + 8 <= buffer.length) {
    const size = buffer.readUInt32BE(offset + 4);
    const payload = buffer.slice(offset + 8, offset + 8 + size);
    output += payload.toString("utf8");
    offset += 8 + size;
  }
  return output;
}

async function orchestration(ctx, logger) {
  const docker = new Docker();
  const containerName = ctx.containerName;
  const imageRepo = ctx.imageRepo;
  const imageTag = 'latest';
  const fullImage = ctx.fullImage;

  let newContainer;
  let oldContainer;
  let oldExists = false;
  let oldWasRunning = false;

  try {
    try {
      await docker.getImage(ctx.baseImage).inspect();
    } catch (e) {
      logger.info(`Pulling base image: ${ctx.baseImage}...`);
      await new Promise((resolve, reject) => {
        docker.pull(ctx.baseImage, (err, stream) => {
          if (err) return reject(err);
          docker.modem.followProgress(stream, (err) => {
            if (err) reject(err);
            else resolve();
          });
        });
      });
    }

    logger.info(`Installing dependencies using ${ctx.installCmd.join(' ')}...`);
    let buildContainer;
    try {
      buildContainer = await docker.createContainer({
        Image: ctx.baseImage,
        Cmd: ctx.installCmd,
        WorkingDir: '/app',
        HostConfig: {
          Binds: [`${ctx.workDir}:/app`],
          Memory: 1024 * 1024 * 1024,
          MemorySwap: 1024 * 1024 * 1024,
          NanoCpus: 1000000000,
          PidsLimit: 256,
          SecurityOpt: ['no-new-privileges']
        }
      });

      await buildContainer.start();
      const stream = await buildContainer.logs({ follow: true, stdout: true, stderr: true });

      // Pipe Docker's raw output directly into our BuildLogger stream
      buildContainer.modem.demuxStream(stream, logger.getStream(), logger.getStream());

      const waitResult = await buildContainer.wait();
      if (waitResult.StatusCode !== 0) {
        throw new Error(`Dependency install failed (exit code ${waitResult.StatusCode}). See build log.`);
      }

      logger.info('Committing image...');
      await buildContainer.commit({
        repo: imageRepo,
        tag: imageTag
      });
    } finally {
      if (buildContainer) {
        try {
          await buildContainer.remove();
        } catch (e) { }
      }
    }

    // User env vars come first so system vars below cannot be overridden
    const envList = [];
    for (const [key, val] of Object.entries(ctx.envVars)) {
      envList.push(`${key}=${val}`);
    }
    envList.push(
      `PORT=3000`,
      `USER_ID=${ctx.userId}`,
      `PYTHONUNBUFFERED=1`
    );

    try {
      newContainer = await docker.createContainer({
        Image: fullImage,
        name: ctx.tmpContainerName,
        Cmd: ctx.runCmd,
        WorkingDir: '/app',
        Env: envList,
        HostConfig: {
          Binds: [`${ctx.workDir}:/app`],
          Memory: 512 * 1024 * 1024,      // 512MB RAM
          MemorySwap: 512 * 1024 * 1024,  // No extra swap
          NanoCpus: 500000000,            // 0.5 CPU
          PidsLimit: 100,                 // Limit forks/threads
          RestartPolicy: {
            Name: "unless-stopped"
          },
          NetworkMode: 'bridge',
          CapDrop: ['ALL'],
          SecurityOpt: ['no-new-privileges']
        },
        Tty: false,
        OpenStdin: false,
        AttachStdout: true,
        AttachStderr: true,
        // Removed User parameter so it runs safely on alpine/slim without manual ID creation
      });

      try {
        oldContainer = docker.getContainer(containerName);
        const oldInfo = await oldContainer.inspect();
        oldExists = true;
        oldWasRunning = !!(oldInfo.State && oldInfo.State.Running);
      } catch (e) {
        if (e.statusCode !== 404) {
          throw e;
        }
        oldContainer = null;
      }

      if (oldWasRunning) {
        try {
          await oldContainer.stop({ t: 10 });
        } catch (e) {
          if (e.statusCode !== 304) {
            throw e;
          }
        }
      }

      await newContainer.start();
      await new Promise((resolve) => setTimeout(resolve, HEALTH_WAIT_MS));

      const health = await newContainer.inspect();
      const healthy =
        health.State &&
        health.State.Running === true &&
        health.State.Restarting === false &&
        health.RestartCount === 0;

      if (!healthy) {
        throw new Error('New container is not healthy');
      }

      if (oldExists) {
        try {
          await oldContainer.remove({ force: true });
        } catch (e) {
          if (e.statusCode !== 404) {
            throw e;
          }
        }
      }

      await newContainer.rename({ name: containerName });
      logger.info(`Runtime container started: ${newContainer.id}`);

      return newContainer;
    } catch (err) {
      let logsText = '';

      if (newContainer) {
        try {
          const logBuffer = await newContainer.logs({ stdout: true, stderr: true, tail: 30 });
          logsText = stripDockerLogHeaders(logBuffer).trim();
        } catch (e) { }

        try {
          await newContainer.stop({ t: 10 });
        } catch (e) { }

        try {
          await newContainer.remove();
        } catch (e) { }
      }

      if (oldExists && oldWasRunning) {
        try {
          await oldContainer.start();
        } catch (e) { }
      }

      const snippet = logsText ? logsText.slice(0, 500) : 'container exited immediately';
      logger.error(`New container failed to start. Last 30 log lines:\n${logsText || '(none)'}`);

      // If createContainer itself failed, there is nothing to roll back.
      if (!newContainer) {
        throw err;
      }

      const rollbackError = new Error(`New version failed to start and was rolled back: ${snippet}`);
      rollbackError.cause = err;
      throw rollbackError;
    }
  } catch (err) {
    logger.error(`Error in orchestration: ${err.message}`);
    throw err;
  }
}

async function pruneOldReleases(ctx) {
  try {
    const releasesDir = path.join(ctx.appDir, 'releases');
    const entries = await fsPromises.readdir(releasesDir, { withFileTypes: true });
    const releaseNames = entries
      .filter((entry) => entry.isDirectory() && /^\d+$/.test(entry.name))
      .map((entry) => entry.name)
      .sort((a, b) => Number(b) - Number(a));

    const keep = new Set(releaseNames.slice(0, 3));
    keep.add(ctx.deploymentId);

    for (const name of releaseNames) {
      if (keep.has(name)) continue;
      try {
        await fsPromises.rm(path.join(releasesDir, name), { recursive: true, force: true });
      } catch (e) { }
    }
  } catch (e) { }
}

/**
 * Main deployment function to use inside your Express API.
 */
async function deployBot({ userId, appName, githubUrl = null, envVars = {}, deploymentId }, zipBuffer = null, logger) {
  let ctx;
  try {
    ctx = new BuildContext(userId, appName, githubUrl, envVars, deploymentId);

    await prepareSource(ctx, zipBuffer, logger);
    await detectRuntime(ctx, logger);
    const container = await orchestration(ctx, logger);

    await pruneOldReleases(ctx);

    return { success: true, containerId: container.id, ctx };
  } catch (err) {
    logger.error(`Deployment Failed: ${err.message}`);
    if (ctx) {
      try {
        await fsPromises.rm(ctx.workDir, { recursive: true, force: true });
      } catch (e) { }
    }
    return { success: false, error: err.message };
  }
}

async function startBot(containerName) {
  const docker = new Docker();
  const container = docker.getContainer(containerName);
  await container.start();
  return { success: true };
}

async function stopBot(containerName) {
  const docker = new Docker();
  const container = docker.getContainer(containerName);
  await container.stop();
  return { success: true };
}

async function restartBot(containerName) {
  const docker = new Docker();
  const container = docker.getContainer(containerName);
  await container.restart();
  return { success: true };
}

module.exports = {
  BuildContext,
  deployBot,
  startBot,
  stopBot,
  restartBot,
  stripDockerLogHeaders
};
