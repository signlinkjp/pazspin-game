import {SPECIAL_ROLE} from './world-data.js';
const KEY='ps-world-v1';
const empty=()=>({unlocked:[],revealed:[],jackpotCount:0,sevenCount:0,settledIds:[],receipts:{}});
export function readCollection(){try{const x=JSON.parse(localStorage.getItem(KEY));return {...empty(),...x,unlocked:Array.isArray(x?.unlocked)?x.unlocked:[],revealed:Array.isArray(x?.revealed)?x.revealed:[],settledIds:Array.isArray(x?.settledIds)?x.settledIds:[],receipts:x?.receipts&&typeof x.receipts==='object'?x.receipts:{}}}catch{return empty()}}
// Store the receipt with the collection in a single write. Replaying a pending spin
// after an interrupted save returns the same award, without advancing the counter twice.
export function recordWins(roles,spinId){const c=readCollection(),fresh=[];if(spinId&&Object.hasOwn(c.receipts,spinId))return c.receipts[spinId];if(spinId&&c.settledIds.includes(spinId))return {fresh,jackpots:0};let jackpots=0;for(const role of roles){const id=SPECIAL_ROLE[role];if(id&&!c.unlocked.includes(id)){c.unlocked.push(id);fresh.push(id)}if(role==='S'){c.sevenCount++;if(c.sevenCount%3===0){c.jackpotCount++;jackpots++}}}const receipt={fresh,jackpots};if(spinId){c.settledIds=[...c.settledIds.slice(-199),spinId];c.receipts[spinId]=receipt;for(const id of Object.keys(c.receipts))if(!c.settledIds.includes(id))delete c.receipts[id]}localStorage.setItem(KEY,JSON.stringify(c));return receipt}
export function reveal(id){const c=readCollection();if(!c.revealed.includes(id)){c.revealed.push(id);localStorage.setItem(KEY,JSON.stringify(c))}}
