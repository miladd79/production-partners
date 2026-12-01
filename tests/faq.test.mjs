import test from 'node:test';
import assert from 'node:assert/strict';
import {faqNextIndex} from '../assets/js/faq.js';
import {readFile} from 'node:fs/promises';
test('topic navigation wraps and supports Home / End',()=>{assert.equal(faqNextIndex(0,'ArrowLeft',4),3);assert.equal(faqNextIndex(3,'ArrowRight',4),0);assert.equal(faqNextIndex(2,'Home',4),0);assert.equal(faqNextIndex(1,'End',4),3);});
test('all twelve answers render server side',async()=>{const s=await readFile(new URL('../components/faq.php',import.meta.url),'utf8');assert.equal((s.match(/class="pp-faq-question"/g)||[]).length,12);assert.ok(!s.includes('#preview-destination'));});
