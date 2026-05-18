import{y as r}from"./index-CyTmn3Kd.js";const s=t=>{const o=new FormData;return t.forEach(a=>o.append("images",a)),r.post("/upload",o).then(a=>a.data.urls)};export{s as u};
