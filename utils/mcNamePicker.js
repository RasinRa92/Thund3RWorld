function pickUsername(list) {
    if (!Array.isArray(list) || list.length === 0) {
        throw new Error("Username list is empty");
    }
    return list[Math.floor(Math.random() * list.length)];
}

module.exports = { pickUsername };
