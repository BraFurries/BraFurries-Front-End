// Runs after `npm run build`. An event's address gets the empty page plus the
// agenda's title and description, so a shared link still has a preview but the
// agenda is never drawn before the event.
import { readFileSync, writeFileSync } from 'node:fs';

const site = 'dist/brafurries-website/browser';
const TAGS = /<title>[\s\S]*?<\/title>|<meta (?:name|property)="(?!viewport)[^>]*>|<link rel="canonical"[^>]*>/g;
const shell = readFileSync(`${site}/index.csr.html`, 'utf8');
const tags = readFileSync(`${site}/eventos/index.html`, 'utf8').match(TAGS) ?? [];
if (!tags.some(tag => tag.startsWith('<title>')) || /ng-server-context/.test(shell)) throw new Error('Unexpected build output: event page shell not written');
writeFileSync(`${site}/eventos/evento.csr.html`, shell.replace(TAGS, '').replace('</head>', () => `${tags.join('\n')}\n</head>`));
