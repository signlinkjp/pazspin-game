import {SPECIAL_ROLE} from './world-data.js';
const KEY='ps-world-v1';
const empty=()=>({unlocked:[],revealed:[],jackpotCount:0,sevenCount:0,settledIds:[]});
export function readCollection(){try{const x=JSON.parse(localStorage.getItem(KEY));return {...empty(),...x,unlocked:Array.isArray(x?.unlocked)?x.unlocked:[],revealed:Array.isArray(x?.revealed)?x.revealed:[]}}catch{return empty()}}
export function recordWins(roles,spinId){const c=readCollection(),fresh=[];if(spinId&&c.settledIds.includes(spinId))return fresh;if(spinId)c.settledIds=[...c.settledIds.slice(-199),spinId];for(const role of roles){const id=SPECIAL_ROLE[role];if(id&&!c.unlocked.includes(id)){c.unlocked.push(id);fresh.push(id)}if(role==='S'){c.sevenCount++;if(c.sevenCount%3===0)c.jackpotCount++}}localStorage.setItem(KEY,JSON.stringify(c));return fresh}
export function reveal(id){const c=readCollection();if(!c.revealed.includes(id)){c.revealed.push(id);localStorage.setItem(KEY,JSON.stringify(c))}}
