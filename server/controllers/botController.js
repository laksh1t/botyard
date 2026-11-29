const dockerService = require('../buildpack/dockerService');
const pool = require('../db');
const Docker = require('dockerode');
const { deployQueue } = require('../queue');
const fs = require('fs');
const {
    isValidAppName,
    parseGithubUrl,
    sanitizeEnvVars,
    checkZipEntries,
    findRequiredFiles
} = require('../utils/validators');

function timeAgo(date) {
    if (!date) return "just now";
    const seconds = Math.floor((new Date() - new Date(date)) / 1000);
    let interval = seconds / 31536000;
    if (interval > 1) return Math.floor(interval) + "y ago";
    interval = seconds / 2592000;
    if (interval > 1) return Math.floor(interval) + "mo ago";
    interval = seconds / 86400;
    if (interval > 1) return Math.floor(interval) + "d ago";
    interval = seconds / 3600;
    if (interval > 1) return Math.floor(interval) + "h ago";
    interval = seconds / 60;
    if (interval > 1) return Math.floor(interval) + "m ago";
    return "just now";
}

exports.deploy = async (req, res) => {
    if (!req.body) {
        req.body = {};
    }

    let { appName, githubUrl, envVars } = req.body;
    const userId = req.user.sub; // User id from the verified JWT (Postgres users.id)

    const rejectAndCleanup = (response, message) => {
        if (req.file) {
            try {
                fs.unlinkSync(req.file.path);
            } catch (e) {
                // Ignore cleanup failures
            }
        }
        return response.status(400).json({ error: message });
    };

    if (!isValidAppName(appName)) {
        return rejectAndCleanup(res, "appName must be 2-39 characters: lowercase letters, numbers and hyphens only");
    }

    if (Boolean(req.file) === Boolean(githubUrl)) {
        return rejectAndCleanup(res, "Provide either a zip file or a githubUrl, not both/neither");
    }

    // Parse the envVars if it was sent as stringified JSON from FormData
    if (typeof envVars === 'string') {
        try {
            envVars = JSON.parse(envVars);
        } catch (e) {
            return rejectAndCleanup(res, "envVars must be valid JSON");
        }
    }

    const sanitizedEnv = sanitizeEnvVars(envVars);
    if (!sanitizedEnv.ok) {
        return rejectAndCleanup(res, sanitizedEnv.error);
    }
    envVars = sanitizedEnv.vars;

    // PRE-FLIGHT CHECKS
    if (req.file) {
        let entries;
        try {
            const AdmZip = require("adm-zip");
            const zip = new AdmZip(req.file.path);
            entries = zip.getEntries();
        } catch (e) {
            return rejectAndCleanup(res, "Pre-flight failed: Invalid or corrupted ZIP file uploaded.");
        }

        const zipCheck = checkZipEntries(entries);
        if (!zipCheck.ok) {
            return rejectAndCleanup(res, `Pre-flight failed: ${zipCheck.error}`);
        }

        const { worker, runtimeTxt, packageJson, requirementsTxt } = findRequiredFiles(entries);

        if (!worker || !runtimeTxt || (packageJson && requirementsTxt) || (!packageJson && !requirementsTxt)) {
            return rejectAndCleanup(res, "Pre-flight failed: Source code MUST contain 'Worker', 'runtime.txt', and exactly one of either 'package.json' or 'requirements.txt'.");
        }
    } else if (githubUrl) {
        const parsed = parseGithubUrl(githubUrl);
        if (!parsed) {
            return rejectAndCleanup(res, "githubUrl must look like https://github.com/owner/repo");
        }

        try {
            const { owner, repo } = parsed;
            const headers = { "User-Agent": "Botyard-PaaS" };

            // GitHub API checks (parallel for speed)
            const checks = await Promise.all([
                fetch(`https://api.github.com/repos/${owner}/${repo}/contents/package.json`, { headers }),
                fetch(`https://api.github.com/repos/${owner}/${repo}/contents/requirements.txt`, { headers }),
                fetch(`https://api.github.com/repos/${owner}/${repo}/contents/Worker`, { headers }),
                fetch(`https://api.github.com/repos/${owner}/${repo}/contents/runtime.txt`, { headers })
            ]);

            const hasPackage = checks[0].ok;
            const hasRequirements = checks[1].ok;
            const hasWorker = checks[2].ok;
            const hasRuntimeTxt = checks[3].ok;

            if (!hasWorker || !hasRuntimeTxt || (hasPackage && hasRequirements) || (!hasPackage && !hasRequirements)) {
                return rejectAndCleanup(res, "Pre-flight failed: GitHub repo MUST contain 'Worker', 'runtime.txt', and exactly one of either 'package.json' or 'requirements.txt' in the root.");
            }
        } catch (e) {
            // If network fails, ignore pre-flight and let the worker handle it
        }

        githubUrl = parsed.cloneUrl;
    }

    const cleanupUploadedFile = () => {
        if (req.file) {
            try {
                fs.unlinkSync(req.file.path);
            } catch (err) {
                // Ignore cleanup failures
            }
        }
    };

    let client;
    let bot;
    let deployment;

    try {
        console.log(`[API] Queuing deployment for user: ${userId}, app: ${appName}`);

        client = await pool.connect();
        await client.query('BEGIN');

        const botResult = await client.query(
            `INSERT INTO bots (user_id, name, github_url) VALUES ($1, $2, $3)
             ON CONFLICT (user_id, name) DO UPDATE SET github_url = EXCLUDED.github_url
             RETURNING *`,
            [userId, appName, githubUrl || null]
        );
        bot = botResult.rows[0];

        await client.query("SELECT id FROM bots WHERE id = $1 FOR UPDATE", [bot.id]);

        const inProgress = await client.query(
            `SELECT id FROM deployments
             WHERE bot_id = $1 AND status IN ('queued', 'building')
               AND created_at > NOW() - INTERVAL '30 minutes'
             LIMIT 1`,
            [bot.id]
        );
        if (inProgress.rowCount > 0) {
            await client.query('ROLLBACK');
            cleanupUploadedFile();
            return res.status(409).json({ error: "A deployment is already in progress for this bot" });
        }

        const versionResult = await client.query(
            "SELECT COALESCE(MAX(version), 0) + 1 AS version FROM deployments WHERE bot_id = $1",
            [bot.id]
        );
        const version = versionResult.rows[0].version;

        const deploymentResult = await client.query(
            `INSERT INTO deployments (bot_id, version, status, "trigger", source_type, source_ref)
             VALUES ($1, $2, 'queued', 'manual', $3, $4)
             RETURNING *`,
            [bot.id, version, req.file ? 'zip' : 'github', req.file ? req.file.originalname : githubUrl]
        );
        deployment = deploymentResult.rows[0];

        await client.query('COMMIT');
    } catch (e) {
        if (client) {
            try {
                await client.query('ROLLBACK');
            } catch (rollbackErr) {
                console.error(rollbackErr);
            }
        }
        console.error(e);
        cleanupUploadedFile();
        return res.status(500).json({ error: "Failed to queue deploy" });
    } finally {
        if (client) client.release();
    }

    try {
        await deployQueue.add('deployBot', {
            botId: bot.id,
            deploymentId: deployment.id,
            userId,
            appName,
            githubUrl,
            envVars,
            filePath: req.file ? req.file.path : null
        });
    } catch (e) {
        console.error(e);
        try {
            await pool.query(
                "UPDATE deployments SET status = 'failed', error = 'Failed to enqueue', finished_at = NOW() WHERE id = $1",
                [deployment.id]
            );
        } catch (updateErr) {
            console.error(updateErr);
        }
        cleanupUploadedFile();
        return res.status(500).json({ error: "Failed to queue deploy" });
    }

    res.json({ message: "Deployment Queued", bot, deployment });
};

exports.action = async (req, res) => {
    const { id, action } = req.params;

    if (!/^\d+$/.test(id)) {
        return res.status(400).json({ error: "Invalid bot id" });
    }

    if (!['start', 'stop', 'restart'].includes(action)) {
        return res.status(400).json({ error: "Invalid action. Use 'start', 'stop' or 'restart'." });
    }

    try {
        const result = await pool.query(
            "SELECT * FROM bots WHERE id = $1 AND user_id = $2",
            [id, req.user.sub]
        );
        if (result.rowCount === 0) {
            return res.status(404).json({ error: "Bot not found" });
        }

        const bot = result.rows[0];
        if (!bot.container_id) {
            return res.status(409).json({ error: "Bot has no container yet" });
        }

        if (action === 'start') {
            await dockerService.startBot(bot.container_id);
            await pool.query("UPDATE bots SET status = 'running' WHERE id = $1", [id]);
            res.json({ message: "Bot started successfully" });
        } else if (action === 'stop') {
            await dockerService.stopBot(bot.container_id);
            await pool.query("UPDATE bots SET status = 'stopped' WHERE id = $1", [id]);
            res.json({ message: "Bot stopped successfully" });
        } else if (action === 'restart') {
            await dockerService.restartBot(bot.container_id);
            await pool.query("UPDATE bots SET status = 'running' WHERE id = $1", [id]);
            res.json({ message: "Bot restarted successfully" });
        }
    } catch (e) {
        console.error(e);
        res.status(500).json({ error: `Failed to ${action} bot` });
    }
};

const logsService = require('../buildpack/logsService');

exports.logs = async (req, res) => {
    const { id } = req.params;

    if (!/^\d+$/.test(id)) {
        return res.status(400).json({ error: "Invalid bot id" });
    }

    try {
        const result = await pool.query(
            "SELECT * FROM bots WHERE id = $1 AND user_id = $2",
            [id, req.user.sub]
        );
        if (result.rowCount === 0) {
            return res.status(404).json({ error: "Bot not found" });
        }

        const bot = result.rows[0];
        if (!bot.container_id) {
            return res.status(409).json({ error: "Bot has no container yet" });
        }

        await logsService.streamRuntimeLogs(bot.container_id, req, res);
    } catch (e) {
        console.error("[Controller] Error handling logs request:", e);
        if (!res.headersSent) {
            res.status(500).json({ error: "Failed to initialize log stream" });
        }
    }
};

exports.getBots = async (req, res) => {
    const userId = req.user.sub;
    try {
        const result = await pool.query(
            `SELECT b.*,
                (SELECT COUNT(*)::int FROM deployments d WHERE d.bot_id = b.id AND d.status = 'succeeded') AS deploys,
                (SELECT d.status FROM deployments d WHERE d.bot_id = b.id ORDER BY d.version DESC LIMIT 1) AS deployment_status,
                (SELECT d.error FROM deployments d WHERE d.bot_id = b.id ORDER BY d.version DESC LIMIT 1) AS deployment_error,
                (SELECT d.finished_at FROM deployments d WHERE d.bot_id = b.id AND d.status = 'succeeded' ORDER BY d.version DESC LIMIT 1) AS last_deployed_at
             FROM bots b
             WHERE b.user_id = $1
             ORDER BY b.created_at DESC`,
            [userId]
        );
        const docker = new Docker();
        const bots = result.rows;

        // Dynamic Polling: Check live status and hardware stats concurrently
        const enrichedBots = await Promise.all(bots.map(async (bot) => {
            bot.memory = "—";
            bot.cpu = "—";
            bot.ago = timeAgo(bot.last_deployed_at || bot.created_at);

            if (!bot.container_id) {
                bot.status = 'pending';
                return bot;
            }

            try {
                const container = docker.getContainer(bot.container_id);
                const data = await container.inspect();

                if (data.State.Restarting) {
                    bot.status = 'crashing';
                } else if (data.State.Running) {
                    bot.status = 'running';
                } else {
                    bot.status = 'stopped';
                }
            } catch (e) {
                bot.status = 'missing'; // Container deleted from docker daemon
            }
            return bot;
        }));

        res.json({ bots: enrichedBots });
    } catch (e) {
        console.error(e);
        res.status(500).json({ error: "Failed to fetch bots" });
    }
};

exports.deployments = async (req, res) => {
    const { id } = req.params;

    if (!/^\d+$/.test(id)) {
        return res.status(400).json({ error: "Invalid bot id" });
    }

    try {
        const owner = await pool.query(
            "SELECT id FROM bots WHERE id = $1 AND user_id = $2",
            [id, req.user.sub]
        );
        if (owner.rowCount === 0) {
            return res.status(404).json({ error: "Bot not found" });
        }

        const result = await pool.query(
            `SELECT id, version, status, "trigger", source_type, source_ref, error, started_at, finished_at, created_at
             FROM deployments
             WHERE bot_id = $1
             ORDER BY version DESC
             LIMIT 20`,
            [id]
        );

        res.json({ deployments: result.rows });
    } catch (e) {
        console.error(e);
        res.status(500).json({ error: "Failed to fetch deployments" });
    }
};
