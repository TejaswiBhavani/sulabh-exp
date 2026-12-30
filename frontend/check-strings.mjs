// Every text shown on screen must exist in every language file, with the same {placeholders}.
import fs from 'node:fs'
import path from 'node:path'
import ts from 'typescript'

const used = new Set()
for (const file of fs.readdirSync('src', { recursive: true })) {
  if (!/\.tsx?$/.test(file)) continue
  const source = ts.createSourceFile(file, fs.readFileSync(path.join('src', file), 'utf8'), 99, true, ts.ScriptKind.TSX)
  const visit = (node) => {
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && ['t', 'k'].includes(node.expression.text)) {
      const text = node.arguments[0]
      if (text && ts.isStringLiteralLike(text)) used.add(text.text)
    }
    ts.forEachChild(node, visit)
  }
  visit(source)
}

const placeholders = (text) => (text.match(/\{\w+\}/g) ?? []).sort().join()
const problems = []
for (const file of fs.readdirSync('src/locales')) {
  const texts = JSON.parse(fs.readFileSync(path.join('src/locales', file), 'utf8'))
  for (const text of used) {
    if (!texts[text]) problems.push(`${file}: missing "${text}"`)
    else if (placeholders(text) !== placeholders(texts[text])) problems.push(`${file}: placeholders differ in "${text}"`)
  }
  for (const text of Object.keys(texts)) if (!used.has(text)) problems.push(`${file}: no longer used "${text}"`)
}
console.log(problems.length ? problems.join('\n') : `${used.size} texts, all translated`)
process.exit(problems.length ? 1 : 0)
