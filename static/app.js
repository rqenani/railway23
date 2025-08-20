
const API = {
  signup: '/api/signup',
  login: '/api/login',
  me: '/api/me',
  users: '/api/users',
  usersOnline: '/api/users-online',
  sendDM: '/api/messages',
  sendGlobal: '/api/messages/global',
  getMessages: (peer) => `/messages?peer=${encodeURIComponent(peer)}`,
  lastMap: '/api/last-map'
};

let state = {
  token: null,
  me: null,
  peer: 'global',
  users: [],
  online: new Set(),
  lastMap: {},
  wsNotify: null
};

function saveToken(t){ localStorage.setItem('token', t); }
function loadToken(){ return localStorage.getItem('token'); }

function headers(){ return state.token ? { 'Authorization': 'Bearer '+state.token, 'Content-Type':'application/json'} : {'Content-Type':'application/json'} }

async function jsonFetch(url, opts={}){
  const res = await fetch(url, opts);
  if(!res.ok){
    const t = await res.text();
    throw new Error(t || ('HTTP '+res.status));
  }
  return res.json();
}

function byId(id){ return document.getElementById(id); }

function beep(){
  const a = byId('beepAudio');
  if(a) { a.currentTime = 0; a.play().catch(()=>{}); }
}

function renderMe(){
  byId('meBox').textContent = state.me ? `👤 ${state.me.display_name} (@${state.me.username})` : '🔒 Pa hyrë';
}

function renderUsers(){
  const q = byId('searchUser').value.toLowerCase().trim();
  const ul = byId('usersList');
  ul.innerHTML='';
  const list = state.users.filter(u => u.username.toLowerCase().includes(q) || u.display_name.toLowerCase().includes(q));
  byId('onlineCount').textContent = `${state.online.size} online`;
  const add = (u)=>{
    const li = document.createElement('li');
    if(state.peer===u.username) li.classList.add('active');
    const name = document.createElement('div');
    name.className = 'name';
    const dot = document.createElement('span');
    dot.className = 'dot'+(state.online.has(u.username)?' online':'');
    const label = document.createElement('span');
    label.textContent = `${u.display_name} (@${u.username})`;
    name.append(dot,label);
    const last = state.lastMap[u.username];
    const right = document.createElement('div');
    right.style.fontSize='11px';
    right.style.color='#9bb0bf';
    right.textContent = last ? new Date(last.ts*1000).toLocaleTimeString() : '';
    li.append(name,right);
    li.onclick = ()=> setPeer(u.username);
    ul.append(li);
  };
  // Global first
  const glLi = document.createElement('li');
  if(state.peer==='global') glLi.classList.add('active');
  const glName = document.createElement('div'); glName.className = 'name';
  const glDot = document.createElement('span'); glDot.className = 'dot online';
  const glLabel = document.createElement('span'); glLabel.textContent = '#global';
  glName.append(glDot, glLabel);
  const glRight = document.createElement('div'); glRight.style.fontSize='11px'; glRight.style.color='#9bb0bf';
  const glLast = state.lastMap['global']; glRight.textContent = glLast ? new Date(glLast.ts*1000).toLocaleTimeString() : '';
  glLi.append(glName, glRight);
  glLi.onclick = ()=> setPeer('global');
  ul.append(glLi);

  list.forEach(add);
}

function renderMessages(items){
  const box = byId('messages');
  box.innerHTML='';
  items.forEach(m => {
    const d = document.createElement('div');
    d.className = 'msg'+(m.sender===state.me?.username?' mine':'');
    const meta = document.createElement('div');
    meta.className = 'meta';
    const who = (m.sender===state.me?.username) ? 'Ti' : m.sender;
    meta.textContent = `${who} • ${new Date(m.ts*1000).toLocaleString()}`;
    const body = document.createElement('div');
    body.textContent = m.body;
    d.append(meta, body);
    box.append(d);
  });
  box.scrollTop = box.scrollHeight;
}

async function refreshUsers(){
  if(!state.token) return;
  try{
    const data = await jsonFetch(API.users, { headers: headers() });
    state.users = data.users.filter(u=>u.username!==state.me?.username);
    state.online = new Set(data.online || []);
    const m = await jsonFetch(API.lastMap, { headers: headers() });
    state.lastMap = m || {};
    renderUsers();
  }catch(e){/* ignore */}
}

async function refreshMessages(){
  if(!state.token) return;
  try{
    const data = await jsonFetch(API.getMessages(state.peer), { headers: headers() });
    renderMessages(data.messages || []);
  }catch(e){/* ignore */}
}

async function setPeer(p){
  state.peer = p;
  byId('peerTitle').textContent = p==='global' ? '#global' : '@'+p;
  await refreshMessages();
}

async function doSignup(){
  const username = byId('username').value.trim();
  const password = byId('password').value.trim();
  if(!username || !password){ alert('Plotëso username & password'); return; }
  const res = await jsonFetch(API.signup, { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({username, password, display_name: username}) });
  state.token = res.token; saveToken(res.token);
  await afterLogin();
}

async function doLogin(){
  const username = byId('username').value.trim();
  const password = byId('password').value.trim();
  if(!username || !password){ alert('Plotëso username & password'); return; }
  const res = await jsonFetch(API.login, { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({username, password}) });
  state.token = res.token; saveToken(res.token);
  await afterLogin();
}

async function doLogout(){
  state.token=null; saveToken(''); state.me=null;
  renderMe(); renderUsers(); byId('messages').innerHTML='';
  if(state.wsNotify){ try{ state.wsNotify.close(); }catch{} state.wsNotify=null; }
}

async function afterLogin(){
  state.me = await jsonFetch(API.me, { headers: headers() });
  renderMe();
  await refreshUsers();
  await setPeer('global');
  connectNotifyWS();
}

async function sendMessage(){
  const text = byId('msg').value.trim();
  if(!text) return;
  if(state.peer==='global'){
    await jsonFetch(API.sendGlobal, { method:'POST', headers: headers(), body: JSON.stringify({text}) });
  }else{
    await jsonFetch(API.sendDM, { method:'POST', headers: headers(), body: JSON.stringify({to: state.peer, text}) });
  }
  byId('msg').value='';
  await refreshMessages();
  await refreshUsers();
}

function connectNotifyWS(){
  if(!state.token) return;
  const ws = new WebSocket(`${location.protocol==='https:'?'wss':'ws'}://${location.host}/ws/notify?token=${encodeURIComponent(state.token)}`);
  state.wsNotify = ws;
  ws.onopen = ()=> console.log('notify ws open');
  ws.onmessage = (ev)=> {
    try{
      const data = JSON.parse(ev.data);
      if(data.type==='presence'){
        state.online = new Set(data.online || []);
        renderUsers();
      }else if(data.type==='room_new'){
        if(state.peer==='global'){
          refreshMessages();
          beep();
        }
        refreshUsers();
      }else if(data.type==='dm_new'){
        if(state.peer===data.message.sender || state.peer===data.message.receiver){
          refreshMessages();
        }
        refreshUsers();
        beep();
      }
    }catch(e){}
  };
  ws.onclose = ()=> { setTimeout(connectNotifyWS, 3000); };
}

function init(){
  document.getElementById('btnSignup').onclick = doSignup;
  document.getElementById('btnLogin').onclick = doLogin;
  document.getElementById('btnLogout').onclick = doLogout;
  document.getElementById('btnGlobal').onclick = ()=> setPeer('global');
  document.getElementById('btnBeep').onclick = beep;
  document.getElementById('send').onclick = sendMessage;
  document.getElementById('msg').addEventListener('keydown', (e)=>{ if(e.key==='Enter') sendMessage(); });
  document.getElementById('searchUser').addEventListener('input', renderUsers);

  const t = loadToken();
  if(t){ state.token=t; jsonFetch(API.me, {headers:headers()}).then(async me=>{ state.me=me; renderMe(); await refreshUsers(); await setPeer('global'); connectNotifyWS(); }).catch(()=>{ doLogout(); }); }
  setInterval(refreshUsers, 4000);
  setInterval(()=>{ if(state.peer) refreshMessages(); }, 3500);
}
document.addEventListener('DOMContentLoaded', init);
