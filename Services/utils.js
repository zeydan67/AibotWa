module.exports = {
    sleep: (ms) => new Promise(r => setTimeout(r, ms)),
    parsePyConfig: (content) => {
        const config = {};
        content.split('\n').forEach(line => {
            if (line.trim() && !line.startsWith('#') && line.includes('=')) {
                const parts = line.split('=');
                const key = parts[0].trim();
                const value = parts.slice(1).join('=').trim();
                if (value === 'True') config[key] = true;
                else if (value === 'False') config[key] = false;
                else if (!isNaN(value)) config[key] = Number(value);
                else config[key] = value.replace(/^['"]|['"]$/g, '');
            }
        });
        return config;
    }
};