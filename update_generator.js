const fs = require('fs');
const path = require('path');

const folders = ['Config', 'Services', 'Shortcut'];
const filesToInclude = [
    'Config/features_config.py',
    'Config/ui_config.js',
    'Services/browser_service.js',
    'Services/scroll_service.js',
    'Services/video_service.js',
    'Services/tab_service.js',
    'Services/navigation_service.js',
    'Services/utils.js',
    'main.js',
    'ErrorFix.md',
    'StepInstall.md',
    'Run.bat',
    'Shortcut/CreateShortcut.vbs',
    'package.json'
];

let filesContent = '';
for (const f of filesToInclude) {
    const content = fs.readFileSync(f, 'utf8').replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$/g, '\\\$');
    filesContent += `files['${f}'] = \`${content}\`;\n\n`;
}

const generatorTemplate = `const fs = require('fs');
const path = require('path');

const folders = ${JSON.stringify(folders)};
const files = {};

${filesContent}

async function generate() {
    console.log("Memulai pembuatan folder...");
    folders.forEach(f => { if (!fs.existsSync(f)) fs.mkdirSync(f); });
    console.log("Menulis file-file codingan...");
    for (const f in files) fs.writeFileSync(f, files[f]);
    console.log("Tools Autroll Pro Berhasil Dibuat Sempurna!");
}
generate();
`;

fs.writeFileSync('generator.js', generatorTemplate);
