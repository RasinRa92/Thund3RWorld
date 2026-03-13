const { status } = require("minecraft-server-util");
const mcBot = require("./mcBot"); // Import the lock

async function getServerStatus(host, port) {
    // 🛑 NEW: If we are handing over, DO NOT PING THE SERVER
    if (typeof mcBot.isHandingOver === 'function' && mcBot.isHandingOver()) {
        return { 
            online: true, 
            handoverInProgress: true, // Special flag
            playersOnline: 999, // Fake high number so auto-join doesn't trigger
            maxPlayers: 0 
        };
    }

    try {
        const res = await status(host, port, {
            timeout: 5000,
            enableSRV: true,
        });

        return {
            online: true,
            playersOnline: res.players?.online ?? 0,
            maxPlayers: res.players?.max ?? 0,
            version: res.version?.name ?? "unknown",
        };
    } catch (err) {
        return { online: false, error: err?.message || String(err) };
    }
}

module.exports = { getServerStatus };