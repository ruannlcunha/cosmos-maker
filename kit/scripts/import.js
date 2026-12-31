// Importa do repositório do Cosmos Maker só o que o projeto usa: npm run cosmos:import
import { buildMaker } from "../shared/buildMaker.js"
import { createCatalog } from "../core/create-catalog.util.js"
import { createImagesModule } from "../core/create-images-module.util.js"
import { execFileSync } from "node:child_process"
import { fileURLToPath } from "node:url"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"

const KIT_FOLDER = path.join(path.dirname(fileURLToPath(import.meta.url)), "..")
const PROJECT_FOLDER = process.cwd()
const CONFIG_PATH = path.join(PROJECT_FOLDER, "cosmos.config.json")

function _readJson(filePath) {
    return JSON.parse(fs.readFileSync(filePath, "utf-8"))
}

function _listJsonFiles(folder) {
    if (!fs.existsSync(folder)) return []
    return fs.readdirSync(folder, { recursive: true, withFileTypes: true })
        .filter((file) => file.isFile() && file.name.endsWith(".json"))
        .map((file) => path.join(file.parentPath, file.name))
        .sort()
}

function _readMaker(repositoryFolder, makerId) {
    const makerFolder = path.join(repositoryFolder, "src", "data", "makers", makerId)
    if (!fs.existsSync(makerFolder)) throw new Error(`[cosmos-kit] O maker "${makerId}" não existe no Cosmos Maker`)

    return buildMaker({
        folder: makerId,
        meta: _readJson(path.join(makerFolder, "maker.json")),
        categories: _readJson(path.join(makerFolder, "categories.json")),
        assetFiles: _listJsonFiles(path.join(makerFolder, "assets"))
            .map((filePath) => ({ path: filePath, data: _readJson(filePath) })),
    })
}

// Personagens salvos pelo Cosmos Maker que estão dentro do projeto
function _findAvatars(avatarsFolder, makerId) {
    return _listJsonFiles(avatarsFolder).map(_readJson).filter((avatar) => avatar.maker === makerId)
}

// Sem perdas: a troca de cores depende da cor exata de cada pixel
async function _copyImage(sourcePath, targetPath, format) {
    fs.mkdirSync(path.dirname(targetPath), { recursive: true })
    if (format === "png") return fs.copyFileSync(sourcePath, targetPath)

    const { default: sharp } = await import("sharp")
    await sharp(sourcePath).webp({ lossless: true }).toFile(targetPath)
}

async function _copyImages(imagePaths, repositoryFolder, imagesFolder, format, convertPath) {
    await Promise.all(imagePaths.map((imagePath) => {
        const sourcePath = path.join(repositoryFolder, "public", "assets", imagePath)
        if (!fs.existsSync(sourcePath)) return console.warn(`Imagem não encontrada no Cosmos Maker: ${imagePath}`)
        return _copyImage(sourcePath, path.join(imagesFolder, convertPath(imagePath)), format)
    }))
}

async function importAssets() {
    if (!fs.existsSync(CONFIG_PATH)) throw new Error("[cosmos-kit] cosmos.config.json não encontrado. Rode na raiz do projeto")

    const config = _readJson(CONFIG_PATH)
    const format = config.format || "webp"
    const convertPath = (imagePath) => imagePath.replace(/\.png$/, `.${format}`)
    const imagesFolder = config.imagesFolder
        ? path.join(PROJECT_FOLDER, config.imagesFolder)
        : path.join(KIT_FOLDER, "assets")
    const repositoryFolder = fs.mkdtempSync(path.join(os.tmpdir(), "cosmos-maker-"))

    try {
        const cloneArguments = ["clone", "--depth", "1", "--branch", config.ref || "main", config.source, repositoryFolder]
        execFileSync("git", cloneArguments, { stdio: "inherit" })

        const avatars = _findAvatars(path.join(PROJECT_FOLDER, config.avatars), config.maker)
        const { catalog, imagePaths, pieceCount } = createCatalog({
            avatars,
            convertPath,
            extraPieces: config.extraPieces,
            maker: _readMaker(repositoryFolder, config.maker),
            views: config.views,
        })
        if (!pieceCount) console.warn(`Nenhuma peça usada. Salve um avatar em "${config.avatars}" ou preencha extraPieces`)

        // A pasta do kit é refeita do zero, então o que deixou de ser usado sai sozinho.
        // Uma pasta pública escolhida na configuração nunca é apagada
        if (!config.imagesFolder) fs.rmSync(imagesFolder, { recursive: true, force: true })
        await _copyImages(imagePaths, repositoryFolder, imagesFolder, format, convertPath)

        const dataFolder = path.join(KIT_FOLDER, "data")
        fs.mkdirSync(dataFolder, { recursive: true })
        fs.writeFileSync(path.join(dataFolder, "catalog.data.json"), `${JSON.stringify(catalog, null, 4)}\n`)
        fs.writeFileSync(
            path.join(dataFolder, "images.data.js"),
            createImagesModule({ format, imagesUrl: config.imagesFolder ? config.imagesUrl : null }),
        )

        console.log(`${pieceCount} peças e ${imagePaths.length} imagens importadas de ${avatars.length} avatar(es).`)
    } finally {
        fs.rmSync(repositoryFolder, { recursive: true, force: true, maxRetries: 3 })
    }
}

await importAssets()
