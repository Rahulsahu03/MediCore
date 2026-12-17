const path = require('path')
const { spawn } = require('child_process')

const root = path.resolve(__dirname, '..')
const wasmDir = path.join(root, 'node_modules', '@next', 'swc-wasm-nodejs')
const env = {
  ...process.env,
  NEXT_TEST_WASM_DIR: wasmDir,
}

const child = spawn(
  process.platform === 'win32' ? 'node_modules\\.bin\\next.cmd' : 'node_modules/.bin/next',
  ['build', '--webpack'],
  { cwd: root, env, stdio: 'inherit', shell: process.platform === 'win32' }
)

child.on('exit', (code) => process.exit(code ?? 1))
