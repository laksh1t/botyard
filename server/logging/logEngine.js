const fs = require('fs');
const path = require('path');
const Docker = require('dockerode');
const docker = new Docker();

// Ensure the build logs directory exists
const buildLogsDir = path.join(__dirname, '../../logs/build');
fs.mkdirSync(buildLogsDir, { recursive: true });

class BuildLogger {
    constructor(id) {
        this.botId = id;
        const logPath = path.join(buildLogsDir, `${id}.log`);
        // Overwrite the previous build log for this bot (MVP requirement)
        this.stream = fs.createWriteStream(logPath, { flags: 'w' });
    }

    // Helper to format timestamps
    _timestamp() {
        return new Date().toISOString();
    }

    // Capture explicit orchestration context from our platform
    info(message) {
        this.stream.write(`[${this._timestamp()}] [Botyard] INFO: ${message}\n`);
    }

    error(message) {
        this.stream.write(`[${this._timestamp()}] [Botyard] ERROR: ${message}\n`);
    }

    // Returns the raw WriteStream for dockerode's demuxStream to pipe into
    getStream() {
        return this.stream;
    }

    // Safely flush and release file descriptor
    close() {
        if (this.stream) {
            this.stream.end();
        }
    }
}

/**
 * Handles the SSE connection for live runtime logs directly from the Docker daemon.
 * @param {string} containerId - The ID or name of the target container
 * @param {Object} res - The Express HTTP response object
 * @param {Object} req - The Express HTTP request object
 */
async function streamRuntimeLogs(containerId, req, res) {
    // Set headers for Server-Sent Events (SSE)
    res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
        'Access-Control-Allow-Origin': '*' // Or restrict to your specific frontend URL
    });

    res.write('data: {"message": "Connecting to container stream..."}\n\n');

    let dockerStream = null;

    try {
        const container = docker.getContainer(containerId);
        
        // dockerode natively handles tail + follow. It will synchronously flush 
        // the last 100 lines before attaching the live streaming listeners.
        dockerStream = await container.logs({ 
            follow: true, 
            stdout: true, 
            stderr: true, 
            tail: 100 
        });

        // Pipe the Docker stream into SSE format
        container.modem.demuxStream(dockerStream, 
            // stdout handler
            {
                write: (chunk) => {
                    const lines = chunk.toString('utf-8').split('\n').filter(Boolean);
                    for (const line of lines) {
                        res.write(`data: ${JSON.stringify({ stream: 'stdout', line })}\n\n`);
                    }
                }
            },
            // stderr handler
            {
                write: (chunk) => {
                    const lines = chunk.toString('utf-8').split('\n').filter(Boolean);
                    for (const line of lines) {
                        res.write(`data: ${JSON.stringify({ stream: 'stderr', line })}\n\n`);
                    }
                }
            }
        );

    } catch (err) {
        console.error(`[LogEngine] Failed to stream logs for ${containerId}:`, err.message);
        res.write(`data: ${JSON.stringify({ stream: 'stderr', line: `Error: ${err.message}` })}\n\n`);
        res.end();
        return;
    }

    // Cleanup: When the browser disconnects, aggressively destroy the Docker stream to prevent memory leaks
    req.on('close', () => {
        console.log(`[LogEngine] Client disconnected from ${containerId} log stream. Cleaning up.`);
        if (dockerStream) {
            dockerStream.destroy();
        }
        res.end();
    });
}

module.exports = {
    BuildLogger,
    streamRuntimeLogs
};
