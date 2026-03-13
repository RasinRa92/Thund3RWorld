// In events/ready.js
const { Events, ActivityType } = require("discord.js");
const mcBot = require('../utils/mcBot'); 
const { startMcBot, stopMcBot, isMcBotOnline, getBotStatus, spawnBuilder } = mcBot;
const { getServerStatus } = require("../utils/mcStatus");
const config = require("../config.json");

// --- 1. Handover State Management ---
let isHandingOver = false;

/**
 * Handover Logic: Gracefully stops the Roamer and starts a Builder
 */
async function handoverToBuilder(builderName) {
    if (isHandingOver) return; 

    isHandingOver = true; // 🔒 LOCK ENGAGED
    console.log(`🔄 Switching roles: Roamer -> Builder (${builderName})`);

    if (isMcBotOnline()) {
        console.log(`⏳ Roamer signing off...`);
        stopMcBot();
        // Wait for server slot to clear
        await new Promise(res => setTimeout(res, 20000));
    }

    try {
        await spawnBuilder(builderName);
    } catch (err) {
        console.error(`❌ Builder join failed: ${err.message}`);
    } finally {
        isHandingOver = false; // 🔓 LOCK RELEASED
    }
}

// --- 2. Helper Functions ---
let startStatusUpdater;
try {
    const updater = require("../utils/statusUpdater");
    startStatusUpdater = updater.startStatusUpdater || updater;
} catch (e) {
    console.warn("⚠️ utils/statusUpdater.js not found. Discord status updates disabled.");
}

function pickUsername(list) {
    if (!Array.isArray(list) || list.length === 0) {
        throw new Error("McBot.mcBotUsernames is missing or empty in config.json");
    }
    return list[Math.floor(Math.random() * list.length)];
}

// --- 3. Discord Event Export ---
module.exports = {
    name: Events.ClientReady,
    once: true,
    async execute(client) {
        console.log(`✅ Logged in as ${client.user.tag}`);

        let lastActionTime = 0;
        const COOLDOWN = 30_000; 
        const mc = config.McBot;
        const CHECK_INTERVAL_MS = 60_000;
        const ROAM_MS = 2 * 60 * 1000;

        if (typeof startStatusUpdater === 'function') {
            try {
                startStatusUpdater(client);
                console.log("✅ Status updater loop initiated");
            } catch (err) {
                console.log("⚠️ Status updater failed to start:", err.message);
            }
        }

        const updateDiscordPresence = () => {
            const currentStatus = getBotStatus();
            const botIsOnline = isMcBotOnline();

            if (!botIsOnline || currentStatus === "Offline") {
                client.user.setPresence({
                    activities: [{ name: 'Server Sleep 💤', type: ActivityType.Playing }],
                    status: 'idle',
                });
            } else {
                client.user.setPresence({
                    activities: [{ name: `MC | ${currentStatus}`, type: ActivityType.Playing }],
                    status: 'online',
                });
            }
        };

        /**
         * Main Logic Loop (The "Tick")
         */
        const tick = async () => {
            if (isHandingOver) {
                console.log("🤫 Silencing Pinger: Handover in progress...");
                updateDiscordPresence(); 
                return;
            }

            const st = await getServerStatus(mc.mcHost, mc.mcPort);
            const now = Date.now();
            const botCurrentlyOnline = isMcBotOnline();

            // A. Handle Server Offline
            if (!st.online) {
                console.log("❌ MC server offline");
                if (botCurrentlyOnline) stopMcBot();
                updateDiscordPresence();
                return;
            }

            console.log(`🟢 Ping players: ${st.playersOnline}/${st.maxPlayers}`);

            // B. Join Logic: Join when server is quiet
            if (st.playersOnline === 0) {
                if (!botCurrentlyOnline && (now - lastActionTime > COOLDOWN)) {
                    lastActionTime = now;
                    const username = pickUsername(mc.mcBotUsernames);
                    console.log(`👣 ${st.playersOnline} player(s) — joining as ${username}`);

                    startMcBot({
                        host: mc.mcHost,
                        port: mc.mcPort,
                        username,
                        version: mc.mcBotVersion,
                        joinMessage: "hi",
                        roamMs: ROAM_MS,
                        roamRadius: 12,
                        leaveIfOtherPlayersAtLeast: 3, // Updated to match your 3+ requirement
                        enforceEveryMs: 3000,
                    }, "READY_JS_TICK");
                }
            }
            // In events/ready.js
            else if (st.playersOnline >= 3 && st.playersOnline !== 999 && botCurrentlyOnline) {
            console.log("👥 3+ players detected — bot leaving to save slots");
            stopMcBot();
}

            updateDiscordPresence();
        };

        await tick().catch(e => console.log("⚠️ Initial tick error:", e));

        setInterval(() => {
            tick().catch((e) => console.log("⚠️ tick error:", e?.message || e));
        }, CHECK_INTERVAL_MS);
    },

    handoverToBuilder,
    getIsHandingOver: () => isHandingOver 
};