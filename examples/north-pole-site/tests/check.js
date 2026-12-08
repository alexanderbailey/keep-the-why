#!/usr/bin/env node
'use strict';
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
let pass = 0, fail = 0;

function ok(cond, name) {
  if (cond) { pass++; console.log(`  ok   ${name}`); }
  else { fail++; console.log(`  FAIL ${name}`); }
}

const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
ok(html.includes('<!DOCTYPE html>'), 'index.html has doctype');
ok(html.includes('<title>'), 'index.html has a title');
ok(html.includes('styles.css'), 'index.html links to stylesheet');
ok(html.includes('main.js'), 'index.html loads main.js');

ok(fs.existsSync(path.join(root, 'css/styles.css')), 'stylesheet exists');
ok(fs.existsSync(path.join(root, 'js/main.js')), 'main.js exists');

const css = fs.readFileSync(path.join(root, 'css/styles.css'), 'utf8');
ok(css.includes('--red'), 'CSS defines color variables');
ok(!css.includes('!important'), 'no !important hacks');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
