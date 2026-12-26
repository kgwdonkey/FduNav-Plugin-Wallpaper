import {execFileSync} from 'node:child_process'

const python = process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3')
execFileSync(python, ['scripts/package.py', ...process.argv.slice(2)], {stdio: 'inherit'})
