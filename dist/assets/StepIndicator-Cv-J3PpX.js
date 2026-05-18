import{an as e}from"./index-CyTmn3Kd.js";import{C as c}from"./check-CJBbrABi.js";function g({steps:a,currentStep:n,onStepClick:l}){return e.jsx("div",{className:"flex items-center w-full",children:a.map((i,t)=>{const s=t<n,r=t===n,o=t<n;return e.jsxs("div",{className:"flex items-center flex-1 last:flex-none",children:[e.jsxs("div",{className:"flex flex-col items-center",children:[e.jsx("button",{type:"button",disabled:!o,onClick:()=>o&&l&&l(t),className:`
                  flex items-center justify-center w-10 h-10 rounded-full font-semibold text-sm transition-all duration-200
                  ${s?"bg-green-500 text-white cursor-pointer hover:bg-green-600":""}
                  ${r?"bg-brand-orange text-white ring-4 ring-orange-200":""}
                  ${!s&&!r?"bg-gray-200 text-gray-500 cursor-not-allowed":""}
                `,children:s?e.jsx(c,{className:"h-5 w-5"}):e.jsx("span",{children:t+1})}),e.jsx("span",{className:`mt-1.5 text-xs font-medium text-center whitespace-nowrap
                  ${r?"text-brand-orange":""}
                  ${s?"text-green-600":""}
                  ${!s&&!r?"text-gray-400":""}
                `,children:i})]}),t<a.length-1&&e.jsx("div",{className:`flex-1 h-0.5 mx-2 mb-5 transition-all duration-300 ${s?"bg-green-400":"bg-gray-200"}`})]},t)})})}export{g as S};
