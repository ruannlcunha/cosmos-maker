#!/usr/bin/env node
// Instala o Cosmos Kit no projeto atual: npx github:ruannlcunha/cosmos-maker init
import { DEFAULT_CONFIG, KIT_FOLDERS, SHARED_FILES } from "../core/kit-files.constant.js"
import { fileURLToPath } from "node:url"
import fs from "node:fs"
import path from "node:path"

const REPOSITORY_FOLDER = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..")
const PROJECT_FOLDER = process.cwd()
const KIT_FOLDER = path.join(PROJECT_FOLDER, "cosmos-kit")

function _copy(source, target) {
    fs.cpSync(path.join(REPOSITORY_FOLDER, source), path.join(KIT_FOLDER, target), { recursive: true })
}

function _writeJson(filePath, content) {
    fs.writeFileSync(filePath, `${JSON.stringify(content, null, 4)}\n`)
}

function _addScript() {
    const packagePath = path.join(PROJECT_FOLDER, "package.json")
    const packageJson = JSON.parse(fs.readFileSync(packagePath, "utf-8"))
    packageJson.scripts = { ...packageJson.scripts, "cosmos:import": "node cosmos-kit/scripts/import.js" }

    if (!packageJson.dependencies?.sharp && !packageJson.devDependencies?.sharp) {
        packageJson.devDependencies = { ...packageJson.devDependencies, sharp: "^0.35.0" }
    }
    _writeJson(packagePath, packageJson)
}

function init() {
    if (!fs.existsSync(path.join(PROJECT_FOLDER, "package.json"))) {
        throw new Error("[cosmos-kit] Rode na raiz do projeto, onde está o package.json")
    }

    // Rodar o init de novo atualiza o código do kit e mantém o que foi importado e a configuração
    KIT_FOLDERS.forEach((folder) => _copy(`kit/${folder}`, folder))
    _copy("kit/scripts/import.js", "scripts/import.js")
    _copy("kit/index.js", "index.js")
    SHARED_FILES.forEach((file) => _copy(file, `shared/${path.basename(file)}`))
    _writeJson(path.join(KIT_FOLDER, "package.json"), { type: "module" })

    const configPath = path.join(PROJECT_FOLDER, "cosmos.config.json")
    if (!fs.existsSync(configPath)) _writeJson(configPath, DEFAULT_CONFIG)
    fs.mkdirSync(path.join(PROJECT_FOLDER, DEFAULT_CONFIG.avatars), { recursive: true })
    _addScript()

    console.log("Cosmos Kit instalado. Próximos passos:")
    console.log("1. npm install")
    console.log(`2. Salve um personagem no Cosmos Maker e coloque o .json em ${DEFAULT_CONFIG.avatars}`)
    console.log("3. npm run cosmos:import")
    console.log("Guia completo: cosmos-kit/docs/INTEGRACAO.md")
}

if (process.argv[2] === "init") init()
else console.log("Uso: npx github:ruannlcunha/cosmos-maker init")
