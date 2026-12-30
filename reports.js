'use strict';
function stats(m,index=-1){
 const a=m.phases.map(()=>0);
 for(let [start,end,phase] of m.rows){
 if(m.obs)end.forEach((v,i)=>{if(v!=null&&(index<0||index===i))a[v]++});
 else a[phase]+=end-start
 }
 return a
}
function hourly(m){
 const hours=new Map();
 function add(t,i,x){
 let d=new Date(t),h=t-((d.getMinutes()*60+d.getSeconds())*1000+d.getMilliseconds());
 if(!hours.has(h))hours.set(h,m.phases.map(()=>0));hours.get(h)[i]+=x;
 return h
 }
 for(let [s,e,p] of m.rows){
 if(m.obs)e.forEach(v=>{if(v!=null)add(s,v,1)});
 else while(s<e){let h=add(s,p,0),b=Math.min(h+3600000,e);hours.get(h)[p]+=b-s;s=b}
 }
 return hours
}
const durationText=ms=>time(ms/1000)+','+String(ms%1000).padStart(3,'0');
const fiNum=(x,n=3)=>x.toLocaleString('fi-FI',{maximumFractionDigits:n});
const cell=(value,style,label)=>({value,style,label});
const shareCell=(n,s)=>cell(s?n/s:0,2,pct(s?n/s:0));
const spanCell=ms=>cell(ms/86400000,3,durationText(ms));
const numCell=x=>cell(x,4,fiNum(x));
const epochCell=t=>cell((t-new Date(t).getTimezoneOffset()*60000)/86400000+25569,5,stamp(t));
function sheets(m){
 const a=stats(m),total=sum(a),val=x=>m.obs?x:spanCell(x);
 const info=[['Nimi',m.name],['Kohde',m.target],['Menetelmä',type(m)],['Alku',epochCell(m.started)],['Loppu',epochCell(m.ended)],['Mittausaika',spanCell(m.ms)]];
 if(m.obs)info.push(['Suunniteltu kesto (min)',+m.minutes],['Havaintoväli (s)',+m.interval],['Ennakkohälytys (s)',+m.alert],['Havaintokierrokset',m.rows.length],['Kirjatut havainnot',total],['Puuttuvat kirjaukset',m.people.length*m.rows.length-total]);
 const result=[['Perustiedot',['Mittaus','Arvo'],info,[30,60]]];
 let counts=m.phases.map(()=>0);if(!m.obs)m.rows.forEach(r=>counts[r[2]]++);
 const title=m.obs?'Havaintoja':'Kesto';
 result.push(['Jakauma',['Työvaihe',title,'Osuus',...m.obs?[]:['Kertoja','Sekuntia','Minuuttia','Tuntia']],a.map((n,i)=>[m.phases[i],val(n),shareCell(n,total),...m.obs?[]:[counts[i],numCell(n/1000),numCell(n/60000),numCell(n/3600000)]]),m.obs?[44,18,16]:[37,19,14,12,16,16,14]]);
 if(m.obs){
 let persons=[],rows=[];
 m.people.forEach((p,j)=>{let b=stats(m,j),s=sum(b);b.forEach((v,i)=>persons.push([p,m.phases[i],v,shareCell(v,s)]))});
 m.rows.forEach(([s,b,t],j)=>b.forEach((v,i)=>rows.push([j+1,epochCell(s),m.people[i],v==null?'':m.phases[v],epochCell(t)])));
 result.push(['Henkilöt',['Henkilö','Työvaihe','Havaintoja','Osuus'],persons,[24,38,16,14]],['Havainnot',['Kierros','Havaintohetki','Henkilö','Työvaihe','Kierros suljettu'],rows,[11,24,24,36,24]])
 }else result.push(['Tapahtumat',['Työvaihe','Alkoi','Loppui','Kesto','Sekuntia','Minuuttia','Tuntia'],m.rows.map(([s,e,i])=>[m.phases[i],epochCell(s),epochCell(e),spanCell(e-s),numCell((e-s)/1000),numCell((e-s)/60000),numCell((e-s)/3600000)]),[34,24,24,19,15,15,14]]);
 let h=[];for(let [start,b] of hourly(m)){let s=sum(b);b.forEach((v,i)=>{if(v)h.push([epochCell(start),m.phases[i],val(v),shareCell(v,s)])})}
 result.push(['Tuntijakauma',['Tunnin alku','Työvaihe',title,'Osuus'],h,[24,40,19,14]]);
 return result
}
const encode=s=>new TextEncoder().encode(s);
function combine(chunks){let buf=new Uint8Array(sum(chunks.map(x=>x.length))),p=0;for(let x of chunks){buf.set(x,p);p+=x.length}return buf}
function zipStore(files){
 const table=Array.from({length:256},(_,c)=>{for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c});
 const le=(n,len=2)=>Array.from({length:len},(_,j)=>(n>>>(8*j))&255);
 let parts=[],central=[],offset=0;
 for(let [name,s] of Object.entries(files)){
 let data=encode(s),path=encode(name),crc=-1;
 for(let x of data)crc=table[(crc^x)&255]^(crc>>>8);
 const common=[...le(20),...le(0),...le(0),...le(0),...le(0x5c21),...le(~crc,4),...le(data.length,4),...le(data.length,4),...le(path.length),0,0];
 let local=Uint8Array.from([80,75,3,4,...common,...path]);
 parts.push(local,data);central.push(Uint8Array.from([80,75,1,2,20,0,...common,...le(0,4),...le(0),...le(0,4),...le(offset,4),...path]));
 offset+=local.length+data.length
 }
 const dir=combine(central),end=Uint8Array.from([80,75,5,6,0,0,0,0,...le(central.length),...le(central.length),...le(dir.length,4),...le(offset,4),0,0]);
 return new Blob([...parts,dir,end],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})
}
function excel(m){
 const ss=sheets(m),xml='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main',rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships',pkg='http://schemas.openxmlformats.org/package/2006/relationships',mime='application/vnd.openxmlformats-officedocument.spreadsheetml.';
 const relationship=(id,t,path)=>'<Relationship Id="rId'+id+'" Type="'+rel+'/'+t+'" Target="'+path+'"/>';
 const override=(path,t)=>'<Override PartName="/xl/'+path+'.xml" ContentType="'+mime+t+'+xml"/>';
 const files={};
 files['[Content_Types].xml']=xml+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'+override('workbook','sheet.main')+override('styles','styles')+ss.map((_,i)=>override('worksheets/sheet'+(i+1),'worksheet')).join('')+'</Types>';
 files['_rels/.rels']=xml+'<Relationships xmlns="'+pkg+'">'+relationship(1,'officeDocument','xl/workbook.xml')+'</Relationships>';
 files['xl/workbook.xml']=xml+'<workbook xmlns="'+ns+'" xmlns:r="'+rel+'"><sheets>'+ss.map(([name],i)=>'<sheet name="'+name+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>').join('')+'</sheets></workbook>';
 files['xl/_rels/workbook.xml.rels']=xml+'<Relationships xmlns="'+pkg+'">'+ss.map((_,i)=>relationship(i+1,'worksheet','worksheets/sheet'+(i+1)+'.xml')).join('')+relationship(ss.length+1,'styles','styles.xml')+'</Relationships>';
 files['xl/styles.xml']=xml+'<styleSheet xmlns="'+ns+'"><numFmts count="4"><numFmt numFmtId="164" formatCode="0.0%"/><numFmt numFmtId="165" formatCode="[h]:mm:ss.000"/><numFmt numFmtId="166" formatCode="0.000"/><numFmt numFmtId="167" formatCode="dd.mm.yyyy hh:mm:ss"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF103359"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="6">'+[0,0,164,165,166,167].map((n,i)=>'<xf numFmtId="'+n+'" fontId="'+(i===1?1:0)+'" fillId="'+(i===1?2:0)+'" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>').join('')+'</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
 ss.forEach(([name,header,rows,widths],i)=>{
 let end=String.fromCharCode(64+header.length)+(rows.length+1);
 files['xl/worksheets/sheet'+(i+1)+'.xml']=xml+'<worksheet xmlns="'+ns+'"><dimension ref="A1:'+end+'"/><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="19"/><cols>'+widths.map((w,k)=>'<col min="'+(k+1)+'" max="'+(k+1)+'" width="'+w+'" customWidth="1"/>').join('')+'</cols><sheetData>'+[header,...rows].map((row,r)=>'<row r="'+(r+1)+'"'+(r?'':' ht="26" customHeight="1"')+'>'+row.map((v,c)=>{
 let addr=String.fromCharCode(65+c)+(r+1);
 if(typeof v==='string')return '<c r="'+addr+'" s="'+(r?0:1)+'" t="inlineStr"><is><t xml:space="preserve">'+esc(v.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g,''))+'</t></is></c>';
 return '<c r="'+addr+'" s="'+(v.style||0)+'"><v>'+(v.value??v)+'</v></c>'
 }).join('')+'</row>').join('')+'</sheetData>'+(i&&rows.length?'<autoFilter ref="A1:'+end+'"/>':'')+'</worksheet>'
 });
 return zipStore(files)
}
// A4, embedded DM Sans and a Unicode map for text selection.
async function pdf(m){
 const objects=[null,null,null],pages=[],add=o=>objects.push(o)-1;
 function stream(b,extra=''){
 const buf=typeof b==='string'?encode(b):b;
 return add(combine([encode('<< /Length '+buf.length+' '+extra+' >>\nstream\n'),buf,encode('\nendstream')]))
 }
 const hex=n=>n.toString(16).padStart(4,'0');
 const fontRefs=[];
 for(let [i,name] of ['regular','bold'].entries()){
 let src=await fetch('./'+name+'.ttf');if(!src.ok)throw Error('font');
 const bytes=new Uint8Array(await src.arrayBuffer()),raw=stream(bytes,'/Length1 '+bytes.length),fname=i?'DMSans-Bold':'DMSans-Regular';
 const desc=add('<< /Type /FontDescriptor /FontName /'+fname+' /Flags 32 /FontBBox [-600 -400 1700 1300] /ItalicAngle 0 /Ascent 1000 /Descent -300 /CapHeight 700 /StemV 90 /FontFile2 '+raw+' 0 R >>');
 const values=Object.entries(fontsData[i]).filter(([k])=>+k>0),width=values.map(([,v])=>v[0]+' ['+v[1]+']').join(' ');
 let map='/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange\n';
 for(let j=0;j<values.length;j+=90){let part=values.slice(j,j+90);map+=part.length+' beginbfchar\n'+part.map(([k,v])=>'<'+hex(v[0])+'> <'+hex(+k)+'>').join('\n')+'\nendbfchar\n'}
 const unicode=stream(map+'endcmap\nCMapName currentdict /CMap defineresource pop\nend\nend');
 let cid=add('<< /Type /Font /Subtype /CIDFontType2 /BaseFont /'+fname+' /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor '+desc+' 0 R /CIDToGIDMap /Identity /W ['+width+'] >>');
 fontRefs.push(add('<< /Type /Font /Subtype /Type0 /BaseFont /'+fname+' /Encoding /Identity-H /DescendantFonts ['+cid+' 0 R] /ToUnicode '+unicode+' 0 R >>'))
 }
 const ink='0.065 0.16 0.28',blue='0.04 0.36 0.86',muted='0.3 0.39 0.5',light='0.94 0.96 0.99';
 const glyph=(c,b)=>fontsData[b][c.codePointAt(0)]||fontsData[b][63];
 const width=(s,size,b=0)=>sum(Array.from(String(s),c=>glyph(c,b)[1]))*size/1000;
 let ops='',y=0;
 function print(s,x,top,size=10,b=0,color=ink){
 let codes=Array.from(String(s).normalize('NFC'),c=>hex(glyph(c,b)[0])).join('');
 ops+=color+' rg BT /F'+b+' '+size+' Tf '+x+' '+(842-top)+' Td <'+codes+'> Tj ET\n'
 }
 function rect(x,y,w,h,color){ops+=color+' rg '+x+' '+(842-y-h)+' '+w+' '+h+' re f\n'}
 function wrap(s,max,size,b=0){
 let out=[],line='';
 for(let word of String(s).replace(/\u202f|\u00a0/g,' ').split(' ')){
 if(line&&width(line+' '+word,size,b)>max){out.push(line);line=''}
 if(line)line+=' ';
 for(let c of word){if(width(line+c,size,b)>max){out.push(line);line=''}line+=c}
 }
 out.push(line);return out
 }
 function finish(){
 if(!ops)return;
 rect(32,800,531,.7,'0.8 0.85 0.9');print('Työntutkija   /   '+type(m),32,818,9,0,muted);print(String(pages.length+1),540,818,9,1,muted);
 const content=stream(ops);
 pages.push(add('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F0 '+fontRefs[0]+' 0 R /F1 '+fontRefs[1]+' 0 R >> >> /Contents '+content+' 0 R >>'));ops=''
 }
 function page(){
 finish();rect(32,26,28,4,blue);print('Työntutkija',32,51,14,1,blue);print(stamp(m.started),460,51,9,0,muted);
 y=80;for(let s of wrap(m.name,522,20,1)){print(s,32,y,20,1);y+=24}y+=4
 }
 page();
 const ss=sheets(m);
 for(let [name,header,rows] of ss){
 if(name==='Perustiedot'){
 for(let [k,v] of rows){
 let lines=wrap(v.label??v,350,10);
 print(k,32,y,10,0,muted);lines.forEach((s,j)=>print(s,198,y+13*j,10,1));y+=18+13*(lines.length-1)
 }y+=14;continue
 }
 if(name==='Tapahtumat'||name==='Havainnot')page();
 if(name==='Jakauma'&&!m.obs){header=header.slice(0,4);rows=rows.map(r=>r.slice(0,4))}
 if(name==='Tapahtumat'){header=header.slice(0,5);rows=rows.map(r=>r.slice(0,5))}
 let widths=({Jakauma:m.obs?[289,115,127]:[199,117,127,88],Henkilöt:[140,205,90,96],Havainnot:[50,112,106,151,112],Tapahtumat:[147,112,112,90,70],Tuntijakauma:[121,213,101,96]})[name];
 function heading(){
 print(name,32,y+13,14,1);y+=24;rect(32,y,531,23,ink);let x=32;
 header.forEach((s,j)=>{print(s,x+6,y+15,9,1,'1 1 1');x+=widths[j]});y+=23
 }
 if(y>700)page();heading();
 rows.forEach((r,k)=>{
 const lines=r.map((v,j)=>wrap(v.label??v,widths[j]-12,9));
 const h=12+12*Math.max(...lines.map(a=>a.length));if(y+h>790){page();heading()}
 if(k%2===0)rect(32,y,531,h,light);
 let x=32;
 lines.forEach((ls,j)=>{
 ls.forEach((s,i)=>print(s,x+6,y+15+i*12,9));
 if(name==='Jakauma'&&j===2){rect(x+51,y+10,65,5,'0.82 0.88 0.97');rect(x+51,y+10,65*r[j].value,5,blue)}
 x+=widths[j]
 });y+=h
 });y+=18
 }
 finish();
 objects[1]='<< /Type /Catalog /Pages 2 0 R >>';objects[2]='<< /Type /Pages /Count '+pages.length+' /Kids ['+pages.map(p=>p+' 0 R').join(' ')+'] >>';
 let chunks=[encode('%PDF-1.7\n%âãÏÓ\n')],offset=chunks[0].length,xref='xref\n0 '+objects.length+'\n0000000000 65535 f \n';
 for(let i=1;i<objects.length;i++){
 xref+=String(offset).padStart(10,'0')+' 00000 n \n';
 let b=combine([encode(i+' 0 obj\n'),typeof objects[i]==='string'?encode(objects[i]):objects[i],encode('\nendobj\n')]);chunks.push(b);offset+=b.length
 }
 chunks.push(encode(xref+'trailer\n<< /Size '+objects.length+' /Root 1 0 R >>\nstartxref\n'+offset+'\n%%EOF\n'));
 return new Blob(chunks,{type:'application/pdf'})
}
