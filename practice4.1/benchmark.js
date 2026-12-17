
const fs = require('fs');
const zlib = require('zlib');
const { pipeline } = require('stream/promises');
const { once } = require('events');
const { performance } = require('perf_hooks');

const TARGET_SIZE = 50 * 1024 * 1024;

const getMemoryMb = () =>
    (process.memoryUsage().rss / 1024 / 1024).toFixed(2);

async function generateBigFile() {
    console.log('\n=== Генерация тестового файла ===');

    const output = fs.createWriteStream('./tmp/big.log');

    const line = 'Это тестовая строка для проверки потоковой обработки Node.js.\n';
    const block = line.repeat(1024);
    const blockSize = Buffer.byteLength(block);

    let written = 0;

    while (written < TARGET_SIZE) {
        if (!output.write(block)) {
            await once(output, 'drain');
        }

        written += blockSize;
    }

    output.end();

    const { finished } = require('stream/promises');
    await finished(output);

    console.log(`Файл создан: ${(written / 1024 / 1024).toFixed(2)} МБ`);
}

async function compressWithBuffer() {
    console.log('\n=== Сжатие через буферизацию ===');

    console.log('RAM до:', getMemoryMb(), 'МБ');

    const start = performance.now();

    const data = await fs.promises.readFile('./tmp/big.log');
    const compressed = zlib.gzipSync(data);

    await fs.promises.writeFile('./tmp/big-buffer.gz', compressed);

    const end = performance.now();

    console.log('RAM после:', getMemoryMb(), 'МБ');
    console.log('Время:', (end - start).toFixed(2), 'мс');
    console.log('Размер архива:', compressed.length, 'байт');
}

async function compressWithStream() {
    console.log('\n=== Сжатие через потоки ===');

    console.log('RAM до:', getMemoryMb(), 'МБ');

    const start = performance.now();

    await pipeline(
        fs.createReadStream('./tmp/big.log'),
        zlib.createGzip(),
        fs.createWriteStream('./tmp/big-stream.gz')
    );

    const end = performance.now();

    console.log('RAM после:', getMemoryMb(), 'МБ');
    console.log('Время:', (end - start).toFixed(2), 'мс');

    const stats = await fs.promises.stat('./tmp/big-stream.gz');
    console.log('Размер архива:', stats.size, 'байт');
}

async function main() {
    try {
        await generateBigFile();
        await compressWithBuffer();
        await compressWithStream();

        console.log('\n=== Проверка результатов ===');

        const bufferStats = await fs.promises.stat('./tmp/big-buffer.gz');
        const streamStats = await fs.promises.stat('./tmp/big-stream.gz');

        console.log('Буферизация:', bufferStats.size, 'байт');
        console.log('Потоки:', streamStats.size, 'байт');

        console.log(
            'Размеры совпадают:',
            bufferStats.size === streamStats.size
        );

    } catch (error) {
        console.error('Ошибка:', error);
    }
}

main();
