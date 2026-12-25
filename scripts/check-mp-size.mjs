/**
 * 微信小程序主包体积自动守卫（剔除 pages-member / pages-mall 分包后校验主包 < 1.8MB）。
 *
 * @author Ateng
 * @since 2026-12-25
 */

import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'

const MP_DIST_DIR = path.resolve(process.cwd(), 'dist/build/mp-weixin')
const SUBPACKAGE_DIRS = new Set(['pages-member', 'pages-mall'])
const MAIN_PACKAGE_LIMIT_BYTES = 1_887_436 // 1.8 MiB（为微信 2 MiB 硬上限预留安全缓冲）

function formatKiB(bytes) {
  return `${(bytes / 1024).toFixed(1)} KiB`
}

function sumDirectoryBytes(dirPath) {
  if (!fs.existsSync(dirPath)) {
    return 0
  }
  let total = 0
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const fullPath = path.join(dirPath, entry.name)
    if (entry.isDirectory()) {
      total += sumDirectoryBytes(fullPath)
    }
    else if (entry.isFile()) {
      total += fs.statSync(fullPath).size
    }
  }
  return total
}

if (!fs.existsSync(MP_DIST_DIR)) {
  console.error(`[check-mp-size] 未找到微信小程序构建产物目录: ${MP_DIST_DIR}`)
  process.exit(1)
}

let mainPackageBytes = 0
const subPackageSizes = new Map()

for (const entry of fs.readdirSync(MP_DIST_DIR, { withFileTypes: true })) {
  const fullPath = path.join(MP_DIST_DIR, entry.name)
  if (entry.isDirectory() && SUBPACKAGE_DIRS.has(entry.name)) {
    subPackageSizes.set(entry.name, sumDirectoryBytes(fullPath))
  }
  else if (entry.isDirectory()) {
    mainPackageBytes += sumDirectoryBytes(fullPath)
  }
  else if (entry.isFile()) {
    mainPackageBytes += fs.statSync(fullPath).size
  }
}

console.log(`[check-mp-size] 主包体积: ${formatKiB(mainPackageBytes)} / 上限 ${formatKiB(MAIN_PACKAGE_LIMIT_BYTES)}`)
for (const [name, bytes] of subPackageSizes.entries()) {
  console.log(`[check-mp-size] 分包 ${name}: ${formatKiB(bytes)}`)
}

if (mainPackageBytes >= MAIN_PACKAGE_LIMIT_BYTES) {
  console.error(
    `[check-mp-size] 主包体积超限！当前 ${mainPackageBytes} 字节，须严格小于 ${MAIN_PACKAGE_LIMIT_BYTES} 字节 (1.8 MiB)。`,
  )
  process.exit(1)
}

console.log('[check-mp-size] 主包体积校验通过。')
