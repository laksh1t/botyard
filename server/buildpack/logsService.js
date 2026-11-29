const logEngine = require('../logging/logEngine');

/**
 * Facade for streaming live container logs directly to the HTTP response.
 * @param {string} containerId - The Docker container ID or name
 * @param {Object} req - The Express request object
 * @param {Object} res - The Express response object
 */
async function streamRuntimeLogs(containerId, req, res) {
    // Abstract the controller from the SSE/Dockerode implementation details
    await logEngine.streamRuntimeLogs(containerId, req, res);
}

module.exports = {
    streamRuntimeLogs
};
