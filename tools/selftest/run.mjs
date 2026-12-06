import { rolldown } from 'rolldown'
import { writeFileSync } from 'node:fs'

const entry = process.argv[2] || '/workspace/tools/selftest/selftest.ts'
const outFile = '/workspace/tools/selftest/.bundle.mjs'

const bundle = await rolldown({ input: entry, platform: 'node' })
const { output } = await bundle.generate({ format: 'esm' })
await bundle.close()
writeFileSync(outFile, output[0].code)
await import(outFile)
