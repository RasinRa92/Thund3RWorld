const fs = require("fs");
const path = require("path");

const file = path.join(__dirname, "..", "data", "state.json");

function readState() {
    try {
        return JSON.parse(fs.readFileSync(file, "utf8"));
    } catch {
        return { lastOnline: null, lastChangeTs: null };
    }
}

function writeState(state) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(state, null, 2));
}

module.exports = { readState, writeState };
