const fs = require('fs');
const path = require('path');
const { Schematic } = require('prismarine-schematic');
const Vec3 = require('vec3');
const { goals } = require('mineflayer-pathfinder');
const config = require("../config.json"); // Use one "../" instead of two

let activeJob = null; 
const BOT_NAMES = config.McBot.builderBots;

const PROGRESS_FILE = path.join(__dirname, "../../build_progress.json");

function saveProgress(schemName, index) {
    const data = { schemName, lastIndex: index, timestamp: new Date() };
    fs.writeFileSync(PROGRESS_FILE, JSON.stringify(data, null, 2));
}

function loadProgress(schemName) {
    if (!fs.existsSync(PROGRESS_FILE)) return 0;
    const data = JSON.parse(fs.readFileSync(PROGRESS_FILE));
    // Only return the index if it's the same schematic
    return data.schemName === schemName ? data.lastIndex : 0;
}

/**
 * Converts player yaw to schematic rotation
 */
function getRotationFromYaw(yaw) {
    const degrees = (yaw * 180 / Math.PI + 360) % 360;
    if (degrees > 315 || degrees <= 45) return 180; 
    if (degrees > 45 && degrees <= 135) return 270; 
    if (degrees > 135 && degrees <= 225) return 0;   
    if (degrees > 225 && degrees <= 315) return 90;  
    return 0;
}

/**
 * Preview for Discord
 */
async function previewBuild(schemName, origin, rotation = 0) {
    const schemPath = path.join(__dirname, "../../schematics", `${schemName}.schem`);
    if (!fs.existsSync(schemPath)) throw new Error(`File not found: ${schemName}.schem`);

    const buffer = fs.readFileSync(schemPath);
    const schem = await Schematic.read(buffer);
    
    return {
        size: schem.size,
        totalBlocks: (schem.size.x * schem.size.y * schem.size.z),
        origin: origin,
        rotation: rotation
    };
}

/**
 * Process schematic with rotation
 */
async function loadAndProcess(schemPath, origin, rotation = 0) {
    const buffer = fs.readFileSync(schemPath);
    const schem = await Schematic.read(buffer);
    const { size } = schem;
    let placements = [];

    for (let y = 0; y < size.y; y++) {
        for (let x = 0; x < size.x; x++) {
            for (let z = 0; z < size.z; z++) {
                const block = schem.getBlock(new Vec3(x, y, z));
                if (!block || block.name === 'air') continue;

                let rx = x, rz = z;
                if (rotation === 90) { rx = size.z - z; rz = x; }
                else if (rotation === 180) { rx = size.x - x; rz = size.z - z; }
                else if (rotation === 270) { rx = z; rz = size.x - x; }

                placements.push({
                    pos: origin.offset(rx, y, rz),
                    name: block.name,
                    state: block.state
                });
            }
        }
    }
    // Sort by Y so we build from the ground up
    return placements.sort((a, b) => a.pos.y - b.pos.y);
}

/**
 * Merged Start Build Process 
 * Includes: Task processing, Bot preparation, Pre-scan, and Worker execution.
 */
async function startBuild(schemPath, origin, rotation, mcBotManager, user, schemName) {
    // 1. Load and process schematic tasks
    const allTasks = await loadAndProcess(schemPath, origin, rotation);
    
    if (!allTasks || allTasks.length === 0) {
        console.error("❌ No tasks generated from schematic.");
        return null;
    }

    // 2. Check for Resume Progress
    const savedIndex = loadProgress(schemName);
    if (savedIndex > 0) {
        await user.send(`🔄 **Resume Detected:** Picking up from block ${savedIndex} of ${allTasks.length}.`);
    }

    // 3. Initialize the global activeJob state
    activeJob = {
        tasks: allTasks,
        total: allTasks.length,
        placed: savedIndex, // Start counting from where we left off
        status: 'initializing',
    };

    try {
        // 4. Get the bot instance
        const bot1 = mcBotManager.getBot();
        if (!bot1) {
            throw new Error("No builder bot found!");
        }

        console.log(`👷 Assignment: ${bot1.username} (${allTasks.length} blocks)`);

        // 5. Setup & Teleport
        bot1.chat('/gamemode creative');
        bot1.chat(`/tp ${origin.x} ${origin.y} ${origin.z}`);
        
        // Wait for chunks to load (approx 2s)
        await new Promise(res => setTimeout(res, 2000));

        // 6. Pre-Build Scan (Optional: skip already placed blocks in scan?)
        const isClear = await performPreBuildScan(bot1, allTasks, user);
        
        if (!isClear) {
            activeJob.status = 'aborted';
            return null; 
        }

        // 7. Handover to Worker
        activeJob.status = 'building';
        // Pass savedIndex to the worker so it knows where to slice the array
        executeWorker(bot1, allTasks, user, schemName, savedIndex);
        
        return activeJob;

    } catch (err) {
        console.error("❌ Failed to start build worker:", err.message);
        if (activeJob) activeJob.status = 'failed';
        throw err;
    }
}

async function performPreBuildScan(bot, tasks, user) {
    if (tasks.length === 0) return true;

    // 1. Calculate the build's boundaries
    const xs = tasks.map(t => t.pos.x);
    const ys = tasks.map(t => t.pos.y);
    const zs = tasks.map(t => t.pos.z);

    const min = { x: Math.min(...xs) - 2, y: Math.min(...ys) - 2, z: Math.min(...zs) - 2 };
    const max = { x: Math.max(...xs) + 2, y: Math.max(...ys) + 2, z: Math.max(...zs) + 2 };

    console.log(`🔍 Scanning area: (${min.x}, ${min.y}, ${min.z}) to (${max.x}, ${max.y}, ${max.z})`);

    // 2. Check for entities in that box
    const blockingEntities = Object.values(bot.entities).filter(entity => {
        // Ignore the bot itself
        if (entity.username === bot.username || entity.name === bot.username) return false;
        
        const p = entity.position;
        return p.x >= min.x && p.x <= max.x &&
               p.y >= min.y && p.y <= max.y &&
               p.z >= min.z && p.z <= max.z;
    });

    if (blockingEntities.length > 0) {
        const names = blockingEntities.map(e => e.username || e.name || "Unknown Entity").join(", ");
        await user.send(`🚫 **BUILD BLOCKED:** Found ${blockingEntities.length} entities in the build area: **${names}**.\n\n` +
                        `Please move them or shift your build coordinates by at least 5 blocks before trying again.`);
        return false; // Scan failed
    }

    await user.send("✅ **Scan Complete:** Area is clear of entities. Starting construction...");
    return true; // Scan passed
}

async function executeWorker(bot, myTasks, user, schemName, startIndex = 0) {
    if (!bot) return;
    bot.chat('/gamemode creative');
    setTimeout(() => { if(bot.creative) bot.creative.startFlying(); }, 1000);

    for (let i = startIndex; i < myTasks.length; i++) {
        const task = myTasks[i];
        if (!activeJob || activeJob.status === 'cancelled') break;

        // 1. Physical skip if already built
        const currentBlock = bot.blockAt(task.pos);
        if (currentBlock && currentBlock.name === task.name) {
            activeJob.placed++;
            continue; 
        }

        try {
            // 2. Movement (Hybrid)
            const dist = bot.entity.position.distanceTo(task.pos);
            if (dist > 10) {
                bot.chat(`/tp ${task.pos.x} ${task.pos.y + 1} ${task.pos.z}`);
                await new Promise(res => setTimeout(res, 400));
            } else if (dist > 1.5) {
                await bot.pathfinder.goto(new goals.GoalNear(task.pos.x, task.pos.y + 1, task.pos.z, 1.5)).catch(() => {
                    bot.chat(`/tp ${task.pos.x} ${task.pos.y + 1} ${task.pos.z}`);
                });
            }

            // 3. Void Filling Logic
            await fillVoidIfFound(bot, task.pos);

            // 4. Item Selection (OP Command)
            let itemName = task.name === 'grass' ? 'short_grass' : task.name;
            bot.chat(`/item replace entity @s weapon.mainhand with minecraft:${itemName}`);
            await new Promise(res => setTimeout(res, 250));

            // 5. Placement
            const ref = bot.blockAt(task.pos.offset(0, -1, 0)) || bot.blockAt(task.pos.offset(1, 0, 0));
            if (ref) {
                await bot.lookAt(ref.position);
                bot.placeBlock(ref, new Vec3(0, 1, 0)).catch(() => {});
            }

            // 6. Housekeeping
            activeJob.placed++;
            if (i % 10 === 0) saveProgress(schemName, i);
            await new Promise(res => setTimeout(res, 300));

        } catch (e) {
            console.log(`👷 Error at block ${i}: ${e.message}`);
        }
    }
    await user.send("🏁 **Build Finalized!**");
}

async function fillVoidIfFound(bot, targetPos) {
    // Check up to 20 blocks down
    const maxDepth = 20;
    let groundFound = false;
    let depth = 1;

    // 1. Scan downwards to find the bottom of the hole
    for (depth = 1; depth <= maxDepth; depth++) {
        const checkPos = targetPos.offset(0, -depth, 0);
        const block = bot.blockAt(checkPos);
        
        if (block && block.name !== 'air' && block.name !== 'void_air' && block.name !== 'cave_air') {
            groundFound = true;
            break;
        }
    }

    // 2. If we found a hole (depth > 1) and ground eventually
    if (groundFound && depth > 1) {
        console.log(`🕳️ Found a ${depth} block deep hole at ${targetPos.x}, ${targetPos.z}. Filling...`);
        
        // We'll use a standard filler block like 'dirt' or 'stone'
        const filler = "minecraft:dirt"; 
        bot.chat(`/item replace entity @s weapon.mainhand with ${filler}`);
        await new Promise(res => setTimeout(res, 200));

        // Fill from the ground up to the target position
        for (let j = depth - 1; j >= 1; j--) {
            const fillPos = targetPos.offset(0, -j, 0);
            const refBlock = bot.blockAt(fillPos.offset(0, -1, 0));
            
            if (refBlock) {
                await bot.lookAt(refBlock.position);
                await bot.placeBlock(refBlock, new Vec3(0, 1, 0)).catch(() => {});
                // Small delay so the server registers the "pillar"
                await new Promise(res => setTimeout(res, 100));
            }
        }
    }
}

module.exports = { 
    startBuild, 
    startBuilding: startBuild, // Alias for command usage, can be removed if not needed
    previewBuild, 
    loadAndProcess, 
    getRotationFromYaw 
};