// Project metadata belongs to this project. Changing a design never edits the CAD engine.
export const project='GoodAncestor/domus';
export const repo='https://github.com/'+project;
export const site=/^https?:/.test(import.meta.url)?new URL('./',import.meta.url).href:'https://iconic-cad.goodancestor.com/domus/';
export const editor=site+'building.html';
export const base={
  revision:'2026-12-18.2',file:'model/domus.json',
  // Historical import, not a revision in the new repository.
  commit:'144b82f07f26c39e63857a7410b1d0eda9a77f9e',
  source:'https://github.com/OpenSourceEcology/iconic-cad/blob/144b82f07f26c39e63857a7410b1d0eda9a77f9e/web/data/domus.json',
  blob:'ca611866af1fd274954da95de9ef91b0f84c1e96'
};
export const credits={
  design:'Andrew Malone · design engineer and author of the 2016 and 2025 essays',
  digital:'Cameron Colby Thomson · builder of Iconic CAD v2, creator of the Domus models, website, walkthrough and AI-assisted illustrations',
  funding:'Good Ancestor Foundation · grant funding for Domus'
};
export const contribution=[
  'Act as the designer’s assistant. Handle repository work yourself with authorized tools. Talk to the designer about the house in their language. Never ask them to use Git, edit code, handle JSON or give you credentials.',
  'Default to a private preview. Before sharing, confirm the destination, public attribution, description and exact design. Keep private drawings, quotes, underlays and chat out. A private save requires no repository action.',
  'For public work the ONLY target is GoodAncestor/domus. Iconic CAD supplies software only. Never send design changes to the software repository or to another project. Read README.md and docs/domus.md in the design repo. Check the current default branch and source file, model revision and expected geometry against the supplied base. The archived import commit identifies the old model only. Never use it as a new branch head.',
  'If you can write, create a unique design/<slug>-<short-id> branch from the latest default branch. Otherwise use your authorized fork and create the branch there. If there is no authorized route, return a portable file plus a two-sentence summary for the project team. Do not claim publication.',
  'A new independent variation goes in versions/<slug>.json with a new lineage ID, parent, UTC time, author and rationale. Run node scripts/register.mjs <slug> <saved-file> to register a new design. For a revision of an existing variant, update its own file only after confirming parent ID. Preserve all previous history. Do not replace the reference house.',
  'For a change to the reference design prepare a review request for Andrew Malone. Use model/domus.json as the source. Preserve stable IDs and prior revisions. Check any changed studies, linked heights, walkthrough, cost deltas and exports. Never promote a study or replace the reference model without his design decision.',
  'Run node scripts/sync_domus.mjs and npm test and include results. Inspect the diff and commit only intended project files on the working branch. Open a pull request into GoodAncestor/domus with the parent, rationale, before/after, attribution and tests. Return its real link and status. Never merge automatically or push to the default branch.'
];
export function context(model){
  return {
    project:model?.modules?'Independent Domus kit layout. Use its own geometry.':'Domus · a Caribbean courtyard house. The kitchen connects the inner court to the garden. Preserve the other rooms and both upstairs apartments unless asked.',
    credits,repository:repo,primaryBranch:'main',publishedBase:base,
    modelSource:repo+'/blob/main/'+base.file,notes:repo+'/blob/main/docs/domus.md',
    history:site+'history/',tutorial:site+'design/',versions:site+'versions/',editor,
    workingRevision:model?.revision??base.revision,workingVersion:model?.lineage?.entries?.at(-1)?.id??null,
    solar:model?.modules?undefined:'Read basis.power.solar, solar.js and racking.js. Preserve v1 saves. For v2 keep 610 mm clear in plan between landscape bays, two separate runners per module and one front and one rear mount per runner. Check ICHL-150, frame fit and joist positions independently. East, west and north roof only. Preserve the open courtyard and clear south roof. Only the optional loggia row faces south on reverse-tilt supports above the walkway. Keep its capacity separate from the 20 kWp target. Do not replace L2_pv with an axis-aligned box.',
    coordinates:'Millimetres. Local box [x,y,z,width,depth,height] from the top left of each level. X right, Y down, Z up. Add the level origin for world coordinates. Opening volumes reserve space. Never measure a rendering.',
    review:'Resolve ambiguous dimensions before changing a plan. Preserve unrelated components. Do not imply engineering approval. Present a preview for review before any public action.',
    delivery:'For edits to existing components return a downloadable iconic.change/1 file to open in the editor. Include every dependent component with exact before geometry, valid after geometry and reasons. For bigger redesigns use authorized project tools or return a design proposal.',
    contribution
  };
}
export function complete(model,developer=false){
  const result={
    ...context(model),
    task:'Ask what I want to change and show me the effect. Use my working model rather than reverting to the original. Use the smallest supported edit. For a new wall, addition or subdivision, prepare a full model or source change.',
    format:{schema:'iconic.change/1',revision:model.revision,edits:[{id:'existing ID',before:'current box or null',after:'six numbers',reason:'design intent'}]},
    limits:'1–100 edits to distinct existing IDs. Width, depth and height at least 1 mm. No arbitrary code. The three-opening study uses iconic.domus-openings/1.',
    model
  };
  if(developer)result.development={
    read:['docs/domus.md','js/building.js','js/building-ui.js','openings.js','section.js','solar.js','racking.js','tests/solar.mjs','tests/building.mjs'],
    checks:['node scripts/sync_domus.mjs','npm test'],
    review:'Preserve model IDs, update revision and dependent studies. Review FreeCAD export, plans, costs and walkthrough. Report checks actually performed.'
  };
  return result;
}
export function previewLink(p,es=false){
  return site+'design/?'+new URLSearchParams({office:p.office,portal:p.portal,north:p.north,...(es?{lang:'es'}:{})})+'#compare';
}
export function prompt(brief,es=false,request=''){
  const p=brief.response;
  return [
    es?'Trabaja conmigo en la planta baja de Domus. Responde en español.':'Help me work on the ground floor of Domus. Answer in my language.',
    request.trim()||(es?'Quiero comparar dos anchos para la vista desde el patio.':'Compare two widths for the view from the courtyard.'),
    'Reply with a brief architectural explanation and a clickable link to the requested version. Put all three widths in mm in the URL, keeping the other widths as supplied. Do not show code. The east kitchen opening is centered in a 6553.2 mm span. Preserve the serving hatch and the inside office door.',
    'Current plan · '+previewLink(p,es),
    'For the comparison below only the portal changes. If a different request is given, answer it instead.',
    '3.4 m · '+previewLink({...p,portal:3400},es),
    '3 m · '+previewLink({...p,portal:3000},es),
    'Zero omits that proposed change. Keep at least one. Use whole millimetres except office may use tenths. For changes beyond these controls, explain the design and use the complete model. Do not invent URL options.',
    JSON.stringify({...brief,task:'Return a clickable preview first. Keep technical instructions in the background.'},null,2)
  ].join('\n');
}
export function handoff(model,destination){
  if(!['parent','primary','variant'].includes(destination))throw Error('Unknown submission type');
  const record=model.lineage.entries.at(-1);
  return {...complete(model,true),destination,
    task:'Prepare the attached design for '+({primary:'review by Andrew Malone as a change to the reference house',parent:'a revision to the parent variation only',variant:'publication as a separate named variation'})[destination]+'. Handle technical steps yourself. Confirm public sharing before submitting. If you lack write tools, provide a portable proposal I can share privately.',
    summary:{title:record.title,by:record.author,reason:record.note,parent:record.parent,version:record.id}};
}
