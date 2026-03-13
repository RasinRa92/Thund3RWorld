const mineflayer = require("mineflayer");
const { pathfinder, Movements, goals } = require("mineflayer-pathfinder");
const { GoalNear } = goals;
const MinecraftData = require("minecraft-data");
const config = require("../config.json");

// Import the schematic builder logic
const schematicBuilder = require('./schematicBuilder');

// --- STATE MANAGEMENT ---
let bot = null;             // The Roamer
let bots = {};              // Active builders
let activeIntervals = {}; 
let isHandingOver = false;  // The Lock to prevent race conditions (Aternos slots)

let settings = {
    host: "Thund3RWorld.aternos.me",
    port: 48103,
    username: "ThunderMC",
    version: "1.21.10",
    joinMessage: "hi",
    roamMs: 2 * 60 * 1000,
    roamRadius: 12,
    leaveIfOtherPlayersAtLeast: 2,
    enforceEveryMs: 1000,
    handoverDelay: 45000 // Synced to 45s for Aternos slot clearing
};

const BUILDER_NAMES = config.McBot.builderUsernames || [];

// --- STATUS & EXPORT UTILITIES ---

function getBotStatus() {
    if (bot && bot.entity) return "Roaming";
    const activeBuilder = Object.values(bots).find(b => b && b.entity);
    if (activeBuilder) return `Building (${activeBuilder.username})`;
    if (isHandingOver) return "Handover in Progress";
    return "Offline";
}

function isMcBotOnline() {
    return getBotStatus() !== "Offline";
}

function getIsHandingOver() {
    return isHandingOver;
}

// --- UTILITIES ---

function isBotUsername(username) {
    if (!username) return false;
    return BUILDER_NAMES.includes(username) || username.startsWith("ThunderMC");
}

function countRealPlayers(targetBot) {
    if (!targetBot || !targetBot.players) return 0;
    return Object.values(targetBot.players).filter(p => 
        p.username && !isBotUsername(p.username) && p.username !== targetBot.username
    ).length;
}

function setupPathfinder(targetBot) {
    const mcData = MinecraftData(targetBot.version);
    const move = new Movements(targetBot, mcData);
    move.canDig = false;
    targetBot.pathfinder.setMovements(move);
}

function cleanupAllTimers() {
    Object.keys(activeIntervals).forEach(key => {
        clearInterval(activeIntervals[key]);
        clearTimeout(activeIntervals[key]);
        delete activeIntervals[key];
    });
}

function getBot() {
    return bot;
}

// --- HANDOVER LOGIC ---

async function handoverToBuilder(builderName) {
    if (isHandingOver) return;
    isHandingOver = true; 

    console.log(`🔄 [SYSTEM] Handover Lock ENGAGED.`);

    if (bot) {
        console.log(`⏳ Roamer (${bot.username}) found. Forcing disconnect...`);
        bot.quit();
        bot = null;
        cleanupAllTimers();
    }

    console.log(`⏲️ Total Silence for 45s (No Pings, No Joins)...`);
    await new Promise(res => setTimeout(res, 45000));

    try {
        console.log(`🤖 Requesting Builder: ${builderName}`);
        await spawnBuilder(builderName); 
        console.log(`✅ Builder successfully joined.`);
    } catch (err) {
        console.error(`❌ Builder Error: ${err.message}`);
    } finally {
        isHandingOver = false; 
        console.log(`🔓 [SYSTEM] Handover Lock RELEASED.`);
    }
}

async function handoverToRoamer(builderName) {
    if (isHandingOver) return;
    isHandingOver = true; 

    console.log(`🔄 Switching roles: Builder -> Roamer`);
    
    if (bots[builderName]) {
        bots[builderName].quit();
        delete bots[builderName];
    }

    console.log(`⏲️ Waiting 45s for Aternos slot to clear...`);
    await new Promise(res => setTimeout(res, 45000));

    try {
        startMcBot({}, "HandoverSystem");
    } finally {
        isHandingOver = false; 
    }
}

// --- BOT CORE ---

function startMcBot(opts = {}, caller = "Unknown") {
    settings = { ...settings, ...opts }; 
    
    if (bot) return;
    if (isHandingOver && caller !== "HandoverSystem") return;

    bot = mineflayer.createBot({
        host: settings.host,
        port: settings.port,
        username: settings.username,
        version: settings.version,
        auth: "offline",
        connectTimeout: 90000 
    });

    bot.loadPlugin(pathfinder);

    bot.once("spawn", () => {
        console.log(`✅ Roamer ${settings.username} spawned via ${caller}.`);
        if (settings.joinMessage) bot.chat(settings.joinMessage);

        setupPathfinder(bot);
        startRoamLogic();
        startEnforcerLogic();
        startStuckWatcher();

        if (settings.roamMs > 0) {
            activeIntervals.quitTimer = setTimeout(() => stopMcBot(), settings.roamMs);
        }

        bot.on('chat', (username, message) => {
            if (message === "!build") handoverToBuilder(BUILDER_NAMES[0]);
        });
    });

    bot.on("error", (err) => console.error("⚠️ Roamer Error:", err.message));
    bot.on("end", () => {
        console.log("❌ Roamer disconnected");
        cleanupAllTimers();
        bot = null;
    });

    return bot;
}

async function spawnBuilder(username, attempts = 1) {
    const MAX_ATTEMPTS = 3;
    
    // Return existing bot if already connected
    if (bots[username]) {
        bot = bots[username]; // Ensure the shared 'bot' variable is synced
        return bots[username];
    }

    console.log(`🤖 [Attempt ${attempts}/${MAX_ATTEMPTS}] Builder ${username} connecting...`);

    const builderBot = mineflayer.createBot({
        host: settings.host,
        port: settings.port,
        username: username,
        version: settings.version,
        auth: "offline",
        connectTimeout: 90000 
    });

    return new Promise((resolve, reject) => {
        const timeout = setTimeout(() => {
            console.log(`⚠️ ${username} failed to spawn within 90s.`);
            builderBot.quit();
            if (attempts < MAX_ATTEMPTS) {
                // Retry after a 15s cooldown
                setTimeout(() => resolve(spawnBuilder(username, attempts + 1)), 15000);
            } else {
                reject(new Error(`Max retries reached for ${username}`));
            }
        }, 95000);

        builderBot.once('spawn', () => {
            clearTimeout(timeout);
            console.log(`✅ ${username} is ready to work!`);
            
            // 🛑 CRUCIAL: Assign the internal bot to the shared 'bot' variable
            bot = builderBot; 

            // 1. Initialize Essential Plugins
            builderBot.loadPlugin(pathfinder);
            setupPathfinder(builderBot);
            
            // 2. Register the bot in the global state
            bots[username] = builderBot;

            // 3. Setup Listeners
            builderBot.on('chat', (user, msg) => {
                // Command to switch back to roaming
                if (msg === "!roam") {
                    handoverToRoamer(username);
                }
                
                // Command to start the build
                if (msg === "!startbuild") {
                    console.log(`🏗️ Starting build process for ${username}...`);
                    schematicBuilder.startBuilding(builderBot);
                }
            });

            resolve(builderBot);
        });

        builderBot.on('end', (reason) => {
            console.log(`🔌 ${username} connection ended: ${reason}`);
            delete bots[username];
            // If the active bot disconnects, clear the shared 'bot' reference
            if (bot === builderBot) bot = null; 
        });

        builderBot.on('error', (err) => {
            console.error(`❌ Builder ${username} Error:`, err.message);
        });
    });
}

// --- LOGIC MODULES ---

function startEnforcerLogic() {
    clearInterval(activeIntervals.enforcer);
    activeIntervals.enforcer = setInterval(() => {
        if (!bot) return;
        const realCount = countRealPlayers(bot);
        if (realCount >= settings.leaveIfOtherPlayersAtLeast) {
            console.log(`👥 Rule triggered: ${realCount} players. Roamer leaving.`);
            stopMcBot();
        }
    }, settings.enforceEveryMs);
}

function startRoamLogic() {
    clearInterval(activeIntervals.roam);
    activeIntervals.roam = setInterval(() => {
        if (!bot?.entity) return;
        const p = bot.entity.position;
        const x = p.x + (Math.random() * settings.roamRadius * 2 - settings.roamRadius);
        const z = p.z + (Math.random() * settings.roamRadius * 2 - settings.roamRadius);
        bot.pathfinder.setGoal(new GoalNear(x, p.y, z, 2));
    }, 8000);
}

function startStuckWatcher() {
    let lastPos = null;
    let stuckCount = 0;
    clearInterval(activeIntervals.stuck);
    activeIntervals.stuck = setInterval(() => {
        if (!bot?.entity) return;
        const p = bot.entity.position;
        if (lastPos && p.distanceTo(lastPos) < 0.5) stuckCount++;
        else stuckCount = 0;
        
        lastPos = p.clone();
        if (stuckCount >= 3) {
            bot.pathfinder.stop();
            stuckCount = 0;
        }
    }, 3000);
}

function stopMcBot() {
    if (bot) {
        bot.quit();
        bot = null;
    }
    cleanupAllTimers();
}

function stopAllBuilders() {
    Object.keys(bots).forEach(name => {
        if (bots[name]) bots[name].quit();
        delete bots[name];
    });
}

module.exports = { 
    startMcBot, 
    stopMcBot, 
    spawnBuilder, 
    stopAllBuilders, 
    handoverToBuilder, 
    handoverToRoamer, 
    getBotStatus,
    isMcBotOnline,
    getIsHandingOver,
    getBot: () => bot,
    isHandingOver: () => isHandingOver
};