// node write.mjs: puts the page of data.json into index.html, with its title, description, language and link preview,
// for search engines, link previews and readers without script. Run it before the page goes public and after each change. The rest of index.html stays.
import { readFileSync, writeFileSync } from 'node:fs';
import { fillSiteFile } from '../components/kit/site/index.mjs';

const at = (name) => new URL(name, import.meta.url); const data = JSON.parse(readFileSync(at('./data.json'), 'utf8'));
writeFileSync(at('./index.html'), fillSiteFile(readFileSync(at('./index.html'), 'utf8'), data.site ?? data));
