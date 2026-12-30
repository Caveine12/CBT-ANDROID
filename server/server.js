const express = require("express");
const session = require("express-session");
const bcrypt = require("bcryptjs");
const initSqlJs = require("sql.js");
const multer = require("multer");
const XLSX = require("xlsx");
const fs = require("fs");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;
const ADMIN_SIGNUP_KEY = process.env.ADMIN_SIGNUP_KEY || "CBT-ADMIN-DAFTAR-2026";
const DATA_DIR = path.join(__dirname, "data");
const DB_FILE = path.join(DATA_DIR, "cbt.sqlite");
const LOG_FILE = path.join(__dirname, "logs", "development.log");
fs.mkdirSync(DATA_DIR, {recursive:true});
fs.mkdirSync(path.dirname(LOG_FILE), {recursive:true});

app.use(express.urlencoded({extended:true, limit:"10mb"}));
app.use(express.json({limit:"10mb"}));
app.use(express.static(path.join(__dirname,"public")));
app.use(session({
  secret: process.env.SESSION_SECRET || "ganti-session-secret-untuk-server",
  resave:false, saveUninitialized:false,
  cookie:{httpOnly:true, sameSite:"lax", maxAge: 8*60*60*1000}
}));

const upload = multer({storage:multer.memoryStorage(), limits:{fileSize:5*1024*1024}});
let db;

function log(msg){
  fs.appendFileSync(LOG_FILE, `[${new Date().toISOString()}] ${msg}\n`);
}
function saveDb(){
  fs.writeFileSync(DB_FILE, Buffer.from(db.export()));
}
function run(sql, params=[]){ db.run(sql, params); }
function rows(sql, params=[]){
  const stmt=db.prepare(sql); stmt.bind(params);
  const out=[]; while(stmt.step()) out.push(stmt.getAsObject());
  stmt.free(); return out;
}
function one(sql, params=[]){ return rows(sql,params)[0] || null; }
function esc(s=""){
  return String(s).replace(/[&<>"']/g, c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}
function page(title, body, user=null){
  const nav = user ? `
    <header>
      <a class="brand" href="${user.role === "admin" ? "/admin" : "/student"}">
        <img src="/tutwuri.png" alt="Logo Tut Wuri Handayani" class="brand-logo">
        <span class="brand-text">
          <b>CBT Aplication</b>
          <small>Computer Based Test</small>
        </span>
      </a>
      <nav>
        ${user.role === "admin" ? '<a href="/admin">Dashboard</a>' : '<a href="/student">Beranda</a>'}
        <a href="/profile">Akun</a>
        <a href="/logout">Keluar</a>
      </nav>
    </header>` : "";

  const isLogin = !user && /^Login /.test(title);
  const footer = `
    <footer class="app-footer">
      <div class="footer-copy">© ${new Date().getFullYear()} CBT Aplication. All Rights Reserved.</div>
    </footer>`;

  return `<!doctype html>
  <html lang="id">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <meta name="theme-color" content="#123b72">
    <title>${esc(title)}</title>
    <link rel="stylesheet" href="/style.css">
  </head>
  <body class="${isLogin ? "login-page" : "app-page"}">
    ${nav}
    <main class="${isLogin ? "login-main" : "app-main"}">
      ${isLogin ? body : `<h1>${esc(title)}</h1>${body}`}
    </main>
    ${footer}
  </body>
  </html>`;
}
function msg(t){ return `<p class="notice">${esc(t)}</p>`; }
function requireAuth(role){
  return (req,res,next)=>{
    if(!req.session.user) return res.redirect(role==="admin"?"/admin/login":"/student/login");
    if(role && req.session.user.role!==role) return res.status(403).send(page("Akses ditolak",msg("Anda tidak memiliki izin."),req.session.user));
    next();
  };
}
function current(req){ return req.session.user || null; }

(async()=>{
  const SQL=await initSqlJs({locateFile:file=>path.join(__dirname,"node_modules","sql.js","dist",file)});
  db=fs.existsSync(DB_FILE) ? new SQL.Database(fs.readFileSync(DB_FILE)) : new SQL.Database();
  db.run(`CREATE TABLE IF NOT EXISTS users(
    id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL, name TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'student',
    class_name TEXT DEFAULT '', created_at TEXT DEFAULT CURRENT_TIMESTAMP
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS exams(
    id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, subject TEXT NOT NULL,
    description TEXT DEFAULT '', class_name TEXT DEFAULT '', duration INTEGER NOT NULL DEFAULT 60,
    starts_at TEXT DEFAULT '', ends_at TEXT DEFAULT '', active INTEGER DEFAULT 0,
    show_score INTEGER DEFAULT 1, show_review INTEGER DEFAULT 0, show_key INTEGER DEFAULT 0,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS questions(
    id INTEGER PRIMARY KEY AUTOINCREMENT, exam_id INTEGER NOT NULL, question TEXT NOT NULL,
    a TEXT NOT NULL, b TEXT NOT NULL, c TEXT NOT NULL, d TEXT NOT NULL, e TEXT DEFAULT '',
    answer TEXT NOT NULL, explanation TEXT DEFAULT '',
    FOREIGN KEY(exam_id) REFERENCES exams(id) ON DELETE CASCADE
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS results(
    id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, exam_id INTEGER NOT NULL,
    score REAL NOT NULL, total INTEGER NOT NULL, answers TEXT NOT NULL,
    submitted_at TEXT DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id,exam_id)
  )`);
  db.run("PRAGMA foreign_keys=ON");
  if(!one("SELECT id FROM users WHERE role='admin'")){
    run("INSERT INTO users(username,password,name,role) VALUES(?,?,?,?)",
      ["admin",bcrypt.hashSync("admin123",10),"Administrator","admin"]);
    saveDb(); log("v2.0.0: admin awal dibuat");
  }
  saveDb();
})().catch(err=>{console.error(err); process.exit(1);});

// Separate login pages
app.get("/",(req,res)=>res.redirect(current(req)?(current(req).role==="admin"?"/admin":"/student"):"/student/login"));
function loginPage(role){
  const label = role === "admin" ? "Admin" : "Siswa";
  return page(`Login ${label}`, `
    <section class="login-shell">
      <div class="login-brand">
        <img src="/tutwuri.png" alt="Logo Tut Wuri Handayani" class="tutwuri-logo">
        <div class="login-kicker">CBT Aplication</div>
        <h1>E-Ujian</h1>
        <p>Silakan masuk untuk melanjutkan ke aplikasi CBT E-Ujian.</p>
      </div>
      <form method="post" class="panel login-card">
        <div class="login-heading">
          <span class="login-indicator"></span>
          <div><h2>Login ${label}</h2><small>Masukkan akun yang telah terdaftar</small></div>
        </div>
        <label>Username<input name="username" required autocomplete="username" placeholder="Masukkan username"></label>
        <label>Password<input type="password" name="password" required autocomplete="current-password" placeholder="Masukkan password"></label>
        <button class="login-submit">Masuk sebagai ${label}</button>
        <div class="login-links">
          ${role === "admin" ? '<a href="/student/login">Login Siswa</a><a href="/admin/signup">Daftar Admin</a>' : '<a href="/admin/login">Login Admin</a>'}
        </div>
      </form>
    </section>
  `);
}
app.get("/admin/login",(req,res)=>res.send(loginPage("admin")));
app.post("/admin/login",(req,res)=>{
  const u=one("SELECT * FROM users WHERE username=? AND role='admin'",[req.body.username]);
  if(!u || !bcrypt.compareSync(req.body.password,u.password)) return res.status(401).send(loginPage("admin").replace("</form>",`${msg("Username atau password salah.")}</form>`));
  req.session.user={id:u.id,username:u.username,name:u.name,role:u.role}; res.redirect("/admin");
});
app.get("/admin/signup",(req,res)=>{
  res.send(page("Pendaftaran Admin",`<form method="post" class="panel">
    <p>Pendaftaran admin memerlukan kode pendaftaran dari pengelola sistem.</p>
    <label>Nama lengkap<input name="name" required></label>
    <label>Username<input name="username" required autocomplete="username"></label>
    <label>Password (minimal 8 karakter)<input type="password" name="password" minlength="8" required autocomplete="new-password"></label>
    <label>Konfirmasi password<input type="password" name="confirm_password" minlength="8" required autocomplete="new-password"></label>
    <label>Kode pendaftaran admin<input type="password" name="signup_key" required></label>
    <button>Daftar sebagai admin</button>
    <p><a href="/admin/login">Kembali ke login admin</a></p>
  </form>`));
});
app.post("/admin/signup",(req,res)=>{
  const {name,username,password,confirm_password,signup_key}=req.body;
  if(!name?.trim()||!username?.trim()||!password||password.length<8||password!==confirm_password||signup_key!==ADMIN_SIGNUP_KEY){
    return res.status(400).send(page("Pendaftaran Admin",msg("Pendaftaran gagal. Periksa kode pendaftaran, kelengkapan data, dan kecocokan password.")));
  }
  try{
    run("INSERT INTO users(username,password,name,role) VALUES(?,?,?,'admin')",
      [username.trim(),bcrypt.hashSync(password,10),name.trim()]);
    saveDb(); log("Admin baru mendaftar: "+username.trim());
    res.send(page("Pendaftaran berhasil",`${msg("Akun admin berhasil dibuat. Silakan login.")}<a class="button" href="/admin/login">Login admin</a>`));
  }catch(e){
    res.status(409).send(page("Pendaftaran Admin",msg("Username sudah digunakan. Silakan pilih username lain.")));
  }
});

app.get("/student/login",(req,res)=>res.send(loginPage("student")));
app.post("/student/login",(req,res)=>{
  const u=one("SELECT * FROM users WHERE username=? AND role='student'",[req.body.username]);
  if(!u || !bcrypt.compareSync(req.body.password,u.password)) return res.status(401).send(loginPage("student").replace("</form>",`${msg("Username atau password salah.")}</form>`));
  req.session.user={id:u.id,username:u.username,name:u.name,role:u.role,class_name:u.class_name}; res.redirect("/student");
});
app.get("/logout",(req,res)=>req.session.destroy(()=>res.redirect("/student/login")));

app.get("/profile",requireAuth(),(req,res)=>{
  const u=one("SELECT * FROM users WHERE id=?",[current(req).id]);
  res.send(page("Pengaturan akun",`<form method="post" class="panel">
    <label>Nama tampilan<input name="name" value="${esc(u.name)}" required></label>
    <label>Username baru<input name="username" value="${esc(u.username)}" required></label>
    <label>Password baru <small>(kosongkan jika tidak diganti)</small><input type="password" name="password"></label>
    <button>Simpan perubahan</button></form>`,current(req)));
});
app.post("/profile",requireAuth(),(req,res)=>{
  const u=one("SELECT * FROM users WHERE id=?",[current(req).id]);
  try{
    const username=req.body.username.trim();
    const pass=req.body.password ? bcrypt.hashSync(req.body.password,10) : u.password;
    run("UPDATE users SET name=?,username=?,password=? WHERE id=?",[req.body.name.trim(),username,pass,u.id]);
    req.session.user.name=req.body.name.trim(); req.session.user.username=username;
    saveDb(); log(`Akun diperbarui: user ${u.id}`); res.redirect("/profile");
  }catch(e){res.send(page("Pengaturan akun",msg("Username sudah digunakan atau data tidak valid."),current(req)));}
});

// Admin dashboard
app.get("/admin",requireAuth("admin"),(req,res)=>{
  const exams=rows("SELECT e.*, (SELECT COUNT(*) FROM questions q WHERE q.exam_id=e.id) qcount FROM exams e ORDER BY e.id DESC");
  const users=rows("SELECT id,username,name,class_name,role FROM users ORDER BY role,name");
  res.send(page("Dashboard Admin",`
    <section class="grid">
      <a class="tile" href="/admin/exams/new">＋ Buat ujian</a>
      <a class="tile" href="/admin/users">♙ Kelola akun</a>
      <a class="tile" href="/admin/results">▤ Hasil ujian</a>
    </section>
    <h2>Daftar ujian</h2>${exams.map(e=>`<article class="panel">
      <h3>${esc(e.title)}</h3><p>${esc(e.subject)} · ${e.qcount} soal · ${e.duration} menit</p>
      <p>Status: <b>${e.active?"Aktif":"Nonaktif"}</b> · Kelas: ${esc(e.class_name||"Semua kelas")}</p>
      <a class="button" href="/admin/exams/${e.id}">Kelola ujian & soal</a>
      <form method="post" action="/admin/exams/${e.id}/toggle" class="inline"><button>${e.active?"Nonaktifkan":"Aktifkan"}</button></form>
      <form method="post" action="/admin/exams/${e.id}/delete" class="inline" onsubmit="return confirm('Hapus ujian dan semua soal/hasilnya?')"><button class="danger">Hapus</button></form>
    </article>`).join("")||msg("Belum ada ujian. Buat ujian pertama.")}`,current(req)));
});

app.get("/admin/exams/new",requireAuth("admin"),(req,res)=>res.send(page("Buat ujian",examForm(),current(req))));
function examForm(e={}){
  return `<form method="post" class="panel">
  <label>Nama ujian<input name="title" required value="${esc(e.title||"")}" placeholder="Contoh: ASAJ Basis Data"></label>
  <label>Mata pelajaran<input name="subject" required value="${esc(e.subject||"")}" placeholder="Contoh: Basis Data"></label>
  <label>Deskripsi<textarea name="description">${esc(e.description||"")}</textarea></label>
  <label>Kelas sasaran<input name="class_name" value="${esc(e.class_name||"")}" placeholder="Kosongkan untuk semua kelas"></label>
  <label>Durasi (menit)<input type="number" name="duration" min="1" max="600" value="${e.duration||60}" required></label>
  <label>Mulai (opsional)<input type="datetime-local" name="starts_at" value="${esc(e.starts_at||"")}"></label>
  <label>Selesai (opsional)<input type="datetime-local" name="ends_at" value="${esc(e.ends_at||"")}"></label>
  <h3>Tampilan hasil untuk siswa</h3>
  <label class="check"><input type="checkbox" name="show_score" ${e.show_score===0?"":"checked"}> Tampilkan nilai akhir</label>
  <label class="check"><input type="checkbox" name="show_review" ${e.show_review?"checked":""}> Tampilkan jawaban benar/salah</label>
  <label class="check"><input type="checkbox" name="show_key" ${e.show_key?"checked":""}> Tampilkan kunci jawaban</label>
  <button>Simpan ujian</button></form>`;
}
app.post("/admin/exams/new",requireAuth("admin"),(req,res)=>{
  run(`INSERT INTO exams(title,subject,description,class_name,duration,starts_at,ends_at,show_score,show_review,show_key)
  VALUES(?,?,?,?,?,?,?,?,?,?)`,[req.body.title,req.body.subject,req.body.description,req.body.class_name,
  Number(req.body.duration),req.body.starts_at,req.body.ends_at,req.body.show_score?1:0,req.body.show_review?1:0,req.body.show_key?1:0]);
  saveDb(); log("Ujian dibuat: "+req.body.title); res.redirect("/admin");
});
app.get("/admin/exams/:id",requireAuth("admin"),(req,res)=>{
  const e=one("SELECT * FROM exams WHERE id=?",[req.params.id]); if(!e)return res.status(404).send("Ujian tidak ditemukan");
  const qs=rows("SELECT * FROM questions WHERE exam_id=? ORDER BY id",[e.id]);
  res.send(page("Kelola: "+e.title,`
    <p><b>${esc(e.subject)}</b> · Durasi ${e.duration} menit · ${qs.length} soal</p>
    <a class="button" href="/admin/exams/${e.id}/edit">Edit pengaturan ujian</a>
    <h2>Tambah soal massal</h2>
    <p>Format: tulis soal, lalu baris A), B), C), D), E) dan KUNCI: A/B/C/D/E. Pisahkan soal dengan baris kosong.</p>
    <form method="post" action="/admin/exams/${e.id}/bulk" class="panel">
      <textarea name="bulk" rows="15" required placeholder="1. Apa fungsi database?&#10;A) Menyimpan data&#10;B) Menggambar&#10;C) Mengedit video&#10;D) Memutar musik&#10;KUNCI: A"></textarea>
      <button>Preview & simpan soal massal</button>
    </form>
    <h2>Import Excel / CSV</h2>
    <p>Kolom: question, A, B, C, D, E, answer, explanation. Baris pertama adalah header.</p>
    <form method="post" enctype="multipart/form-data" action="/admin/exams/${e.id}/import" class="panel">
      <input type="file" name="file" accept=".xlsx,.xls,.csv" required><button>Import file</button>
    </form>
    <h2>Daftar soal (${qs.length})</h2>
    ${qs.map((q,i)=>`<article class="panel"><b>${i+1}. ${esc(q.question)}</b><p>A. ${esc(q.a)}<br>B. ${esc(q.b)}<br>C. ${esc(q.c)}<br>D. ${esc(q.d)}<br>E. ${esc(q.e)}</p><p>Kunci: <b>${esc(q.answer)}</b></p>
    <form method="post" action="/admin/questions/${q.id}/delete" onsubmit="return confirm('Hapus soal ini?')"><button class="danger">Hapus soal</button></form></article>`).join("")||msg("Bank soal ujian ini masih kosong.")}
    <p><a href="/admin">← Kembali ke dashboard</a></p>`,current(req)));
});
app.get("/admin/exams/:id/edit",requireAuth("admin"),(req,res)=>{
  const e=one("SELECT * FROM exams WHERE id=?",[req.params.id]); if(!e)return res.status(404).send("Tidak ditemukan");
  res.send(page("Edit pengaturan ujian",`<form method="post" class="panel">
    <label>Nama ujian<input name="title" required value="${esc(e.title)}"></label>
    <label>Mata pelajaran<input name="subject" required value="${esc(e.subject)}"></label>
    <label>Deskripsi<textarea name="description">${esc(e.description)}</textarea></label>
    <label>Kelas<input name="class_name" value="${esc(e.class_name)}"></label>
    <label>Durasi (menit)<input type="number" min="1" max="600" name="duration" value="${e.duration}"></label>
    <label>Mulai<input type="datetime-local" name="starts_at" value="${esc(e.starts_at)}"></label>
    <label>Selesai<input type="datetime-local" name="ends_at" value="${esc(e.ends_at)}"></label>
    <label class="check"><input type="checkbox" name="show_score" ${e.show_score?"checked":""}> Tampilkan nilai</label>
    <label class="check"><input type="checkbox" name="show_review" ${e.show_review?"checked":""}> Tampilkan benar/salah</label>
    <label class="check"><input type="checkbox" name="show_key" ${e.show_key?"checked":""}> Tampilkan kunci jawaban</label>
    <button>Simpan</button></form>`,current(req)));
});
app.post("/admin/exams/:id/edit",requireAuth("admin"),(req,res)=>{
  run(`UPDATE exams SET title=?,subject=?,description=?,class_name=?,duration=?,starts_at=?,ends_at=?,show_score=?,show_review=?,show_key=? WHERE id=?`,
  [req.body.title,req.body.subject,req.body.description,req.body.class_name,Number(req.body.duration),req.body.starts_at,req.body.ends_at,req.body.show_score?1:0,req.body.show_review?1:0,req.body.show_key?1:0,req.params.id]);
  saveDb(); res.redirect("/admin/exams/"+req.params.id);
});
app.post("/admin/exams/:id/toggle",requireAuth("admin"),(req,res)=>{
  const e=one("SELECT active FROM exams WHERE id=?",[req.params.id]); if(e){run("UPDATE exams SET active=? WHERE id=?",[e.active?0:1,req.params.id]);saveDb();} res.redirect("/admin");
});
app.post("/admin/exams/:id/delete",requireAuth("admin"),(req,res)=>{
  run("DELETE FROM results WHERE exam_id=?",[req.params.id]); run("DELETE FROM questions WHERE exam_id=?",[req.params.id]); run("DELETE FROM exams WHERE id=?",[req.params.id]); saveDb(); res.redirect("/admin");
});
function parseBulk(raw){
  const blocks=raw.split(/\n\s*\n/).map(x=>x.trim()).filter(Boolean), out=[];
  for(const block of blocks){
    const lines=block.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
    const q={question:"",a:"",b:"",c:"",d:"",e:"",answer:"",explanation:""};
    for(const line of lines){
      let m=line.match(/^([A-E])\s*[\)\.\:\-]\s*(.+)$/i);
      if(m){q[m[1].toLowerCase()]=m[2];continue;}
      m=line.match(/^(?:KUNCI|JAWABAN)\s*[:=]\s*([A-E])$/i);
      if(m){q.answer=m[1].toUpperCase();continue;}
      m=line.match(/^(?:PEMBAHASAN|EXPLANATION)\s*[:=]\s*(.+)$/i);
      if(m){q.explanation=m[1];continue;}
      if(!q.question) q.question=line.replace(/^\d+[\.\)]\s*/,"");
      else q.question+=" "+line;
    }
    if(q.question && q.a && q.b && q.c && q.d && /^[A-E]$/.test(q.answer)) out.push(q);
  }
  return out;
}
app.post("/admin/exams/:id/bulk",requireAuth("admin"),(req,res)=>{
  const parsed=parseBulk(req.body.bulk||"");
  if(!parsed.length)return res.send(page("Import soal",msg("Tidak ada soal valid. Pastikan setiap soal memiliki pilihan A-D dan KUNCI: A."),current(req)));
  parsed.forEach(q=>run("INSERT INTO questions(exam_id,question,a,b,c,d,e,answer,explanation) VALUES(?,?,?,?,?,?,?,?,?)",
    [req.params.id,q.question,q.a,q.b,q.c,q.d,q.e,q.answer,q.explanation]));
  saveDb(); log(`${parsed.length} soal dimasukkan massal ke ujian ${req.params.id}`);
  res.redirect("/admin/exams/"+req.params.id);
});
app.post("/admin/exams/:id/import",requireAuth("admin"),upload.single("file"),(req,res)=>{
  if(!req.file)return res.redirect("/admin/exams/"+req.params.id);
  try{
    const wb=XLSX.read(req.file.buffer,{type:"buffer"});
    const data=XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{defval:""});
    let count=0;
    for(const r of data){
      const get=(k)=>r[k]??r[k.toLowerCase()]??"";
      const q={question:get("question"),a:get("A"),b:get("B"),c:get("C"),d:get("D"),e:get("E"),answer:String(get("answer")).toUpperCase().trim(),explanation:get("explanation")};
      if(q.question&&q.a&&q.b&&q.c&&q.d&&/^[A-E]$/.test(q.answer)){
        run("INSERT INTO questions(exam_id,question,a,b,c,d,e,answer,explanation) VALUES(?,?,?,?,?,?,?,?,?)",[req.params.id,q.question,q.a,q.b,q.c,q.d,q.e,q.answer,q.explanation]);count++;
      }
    }
    saveDb(); log(`${count} soal diimpor dari file ke ujian ${req.params.id}`);
    res.redirect("/admin/exams/"+req.params.id);
  }catch(err){res.send(page("Import gagal",msg("File tidak dapat dibaca. Periksa format kolom."),current(req)));}
});
app.post("/admin/questions/:id/delete",requireAuth("admin"),(req,res)=>{
  const q=one("SELECT exam_id FROM questions WHERE id=?",[req.params.id]); if(q){run("DELETE FROM questions WHERE id=?",[req.params.id]);saveDb();res.redirect("/admin/exams/"+q.exam_id);}else res.redirect("/admin");
});

// User management
app.get("/admin/users",requireAuth("admin"),(req,res)=>{
  const users=rows("SELECT id,username,name,role,class_name FROM users ORDER BY role,name");
  res.send(page("Kelola akun",`<form method="post" action="/admin/users" class="panel">
    <h2>Tambah akun</h2><label>Nama<input name="name" required></label><label>Username<input name="username" required></label>
    <label>Password awal<input name="password" required></label><label>Peran<select name="role"><option value="student">Siswa</option><option value="admin">Admin</option></select></label>
    <label>Kelas (untuk siswa)<input name="class_name"></label><button>Buat akun</button></form>
    <h2>Daftar pengguna</h2>${users.map(u=>`<article class="panel"><b>${esc(u.name)}</b> · ${esc(u.username)} · ${u.role} · ${esc(u.class_name||"-")}
    <form method="post" action="/admin/users/${u.id}/update" class="stack">
      <input name="name" value="${esc(u.name)}" required><input name="username" value="${esc(u.username)}" required>
      <input name="password" placeholder="Password baru (kosongkan jika tidak diubah)">
      <input name="class_name" value="${esc(u.class_name||"")}" placeholder="Kelas">
      <button>Perbarui akun</button>
    </form>${u.id!==current(req).id?`<form method="post" action="/admin/users/${u.id}/delete" onsubmit="return confirm('Hapus akun ini?')"><button class="danger">Hapus akun</button></form>`:""}</article>`).join("")}</main>`,current(req)));
});
app.post("/admin/users",requireAuth("admin"),(req,res)=>{
  try{run("INSERT INTO users(username,password,name,role,class_name) VALUES(?,?,?,?,?)",
    [req.body.username.trim(),bcrypt.hashSync(req.body.password,10),req.body.name.trim(),req.body.role,req.body.class_name||""]);saveDb();log("Akun baru dibuat: "+req.body.username);res.redirect("/admin/users");}
  catch(e){res.send(page("Kelola akun",msg("Gagal membuat akun. Username mungkin sudah dipakai."),current(req)));}
});
app.post("/admin/users/:id/update",requireAuth("admin"),(req,res)=>{
  const u=one("SELECT * FROM users WHERE id=?",[req.params.id]); if(!u)return res.redirect("/admin/users");
  try{run("UPDATE users SET name=?,username=?,password=?,class_name=? WHERE id=?",
    [req.body.name.trim(),req.body.username.trim(),req.body.password?bcrypt.hashSync(req.body.password,10):u.password,req.body.class_name||"",u.id]);
    saveDb(); if(u.id===current(req).id){req.session.user.name=req.body.name;req.session.user.username=req.body.username;} res.redirect("/admin/users");}
  catch(e){res.send(page("Kelola akun",msg("Username sudah digunakan."),current(req)));}
});
app.post("/admin/users/:id/delete",requireAuth("admin"),(req,res)=>{
  if(Number(req.params.id)!==current(req).id){run("DELETE FROM results WHERE user_id=?",[req.params.id]);run("DELETE FROM users WHERE id=? AND role='student'",[req.params.id]);saveDb();}
  res.redirect("/admin/users");
});

// Student exam workflow
app.get("/student",requireAuth("student"),(req,res)=>{
  const u=one("SELECT * FROM users WHERE id=?",[current(req).id]);
  const exams=rows("SELECT * FROM exams WHERE active=1 ORDER BY id DESC");
  res.send(page("Beranda Siswa",`<p>Selamat datang, <b>${esc(u.name)}</b> (${esc(u.class_name||"Belum ada kelas")}).</p>
    ${exams.filter(e=>!e.class_name||e.class_name===u.class_name).map(e=>{
      const done=one("SELECT id,score,total FROM results WHERE user_id=? AND exam_id=?",[u.id,e.id]);
      const now=Date.now(), start=e.starts_at?new Date(e.starts_at).getTime():0, end=e.ends_at?new Date(e.ends_at).getTime():Infinity;
      const available=now>=start&&now<=end;
      return `<article class="panel"><h2>${esc(e.title)}</h2><p>Mapel: ${esc(e.subject)} · Durasi: ${e.duration} menit</p><p>${esc(e.description)}</p>
      ${done?`<p>Sudah dikerjakan. <a href="/student/results/${done.id}">Lihat hasil</a></p>`:available?`<a class="button" href="/student/exams/${e.id}">Mulai ujian</a>`:msg("Ujian belum dibuka atau jadwal telah berakhir.")}</article>`;
    }).join("")||msg("Belum ada ujian aktif untuk kelas Anda.")}`,current(req)));
});
app.get("/student/exams/:id",requireAuth("student"),(req,res)=>{
  const e=one("SELECT * FROM exams WHERE id=? AND active=1",[req.params.id]);
  if(!e)return res.status(404).send(page("Ujian",msg("Ujian tidak tersedia."),current(req)));
  const u=one("SELECT * FROM users WHERE id=?",[current(req).id]);
  if(e.class_name&&e.class_name!==u.class_name)return res.status(403).send("Ujian bukan untuk kelas Anda.");
  if(one("SELECT id FROM results WHERE user_id=? AND exam_id=?",[u.id,e.id]))return res.redirect("/student");
  const now=Date.now(); if((e.starts_at&&now<new Date(e.starts_at).getTime())||(e.ends_at&&now>new Date(e.ends_at).getTime()))return res.send(page("Ujian",msg("Di luar jadwal ujian."),current(req)));
  const qs=rows("SELECT id,question,a,b,c,d,e FROM questions WHERE exam_id=? ORDER BY id",[e.id]);
  if(!qs.length)return res.send(page("Ujian",msg("Belum ada soal."),current(req)));
  req.session.examStarted=req.session.examStarted||{};
  const key=e.id+":"+u.id; req.session.examStarted[key]=req.session.examStarted[key]||Date.now();
  const start=req.session.examStarted[key], remain=Math.max(0,e.duration*60-Math.floor((Date.now()-start)/1000));
  res.send(page(e.title,`<p><b>${esc(e.subject)}</b> · Waktu tersisa: <strong id="timer"></strong></p>
    <form id="examForm" method="post" action="/student/exams/${e.id}/submit" class="panel">
    ${qs.map((q,i)=>`<fieldset><legend>${i+1}. ${esc(q.question)}</legend>${["a","b","c","d","e"].filter(k=>q[k]).map(k=>`<label class="option"><input type="radio" name="q_${q.id}" value="${k.toUpperCase()}"> ${k.toUpperCase()}. ${esc(q[k])}</label>`).join("")}</fieldset>`).join("")}
    <button>Kirim jawaban</button></form>
    <script>let left=${remain};const el=document.getElementById('timer');function tick(){let m=Math.floor(left/60),s=left%60;el.textContent=m+':'+String(s).padStart(2,'0');if(left<=0){document.getElementById('examForm').submit();return;}left--;}tick();setInterval(tick,1000);</script>`,current(req)));
});
app.post("/student/exams/:id/submit",requireAuth("student"),(req,res)=>{
  const e=one("SELECT * FROM exams WHERE id=?",[req.params.id]); const u=one("SELECT * FROM users WHERE id=?",[current(req).id]);
  if(!e||one("SELECT id FROM results WHERE user_id=? AND exam_id=?",[u.id,e.id]))return res.redirect("/student");
  const key=e.id+":"+u.id, started=req.session.examStarted?.[key];
  if(!started)return res.status(400).send("Sesi ujian tidak ditemukan.");
  const qs=rows("SELECT * FROM questions WHERE exam_id=?",[e.id]); let correct=0;
  const answers=qs.map(q=>{const selected=String(req.body["q_"+q.id]||"").toUpperCase();const ok=selected===q.answer;if(ok)correct++;return {question:q.question,selected,answer:q.answer,correct:ok,options:{A:q.a,B:q.b,C:q.c,D:q.d,E:q.e},explanation:q.explanation};});
  const score=qs.length?Math.round(correct/qs.length*100):0;
  run("INSERT INTO results(user_id,exam_id,score,total,answers) VALUES(?,?,?,?,?)",[u.id,e.id,score,qs.length,JSON.stringify(answers)]);
  saveDb(); delete req.session.examStarted[key]; log(`Ujian ${e.id} diselesaikan oleh siswa ${u.id}`);
  res.redirect("/student");
});
app.get("/student/results/:id",requireAuth("student"),(req,res)=>{
  const r=one("SELECT r.*,e.title,e.subject,e.show_score,e.show_review,e.show_key FROM results r JOIN exams e ON e.id=r.exam_id WHERE r.id=? AND r.user_id=?",[req.params.id,current(req).id]);
  if(!r)return res.status(404).send("Hasil tidak ditemukan.");
  const ans=JSON.parse(r.answers);
  res.send(page("Hasil ujian",`${r.show_score?`<h2>Nilai: ${r.score}</h2>`:msg("Nilai disembunyikan oleh admin.")}<p>${esc(r.title)} · ${esc(r.subject)}</p>
    ${r.show_review?ans.map((a,i)=>`<article class="panel"><b>${i+1}. ${esc(a.question)}</b><p>Jawaban Anda: ${esc(a.selected||"Tidak dijawab")} — <b>${a.correct?"Benar":"Salah"}</b></p>${r.show_key?`<p>Kunci: ${esc(a.answer)}</p>`:""}${a.explanation?`<p>Pembahasan: ${esc(a.explanation)}</p>`:""}</article>`).join(""):msg("Pembahasan jawaban disembunyikan oleh admin.")}<a href="/student">Kembali</a>`,current(req)));
});
app.get("/admin/results",requireAuth("admin"),(req,res)=>{
  const rs=rows("SELECT r.*,u.name,u.username,e.title,e.subject FROM results r JOIN users u ON u.id=r.user_id JOIN exams e ON e.id=r.exam_id ORDER BY r.submitted_at DESC");
  res.send(page("Rekap hasil ujian",`${rs.map(r=>`<article class="panel"><b>${esc(r.name)}</b> (${esc(r.username)})<p>${esc(r.title)} · ${esc(r.subject)}</p><p>Nilai: <b>${r.score}</b> · ${r.total} soal · ${esc(r.submitted_at)}</p><a href="/admin/results/${r.id}">Detail jawaban</a></article>`).join("")||msg("Belum ada hasil ujian.")}<a href="/admin">Kembali</a>`,current(req)));
});
app.get("/admin/results/:id",requireAuth("admin"),(req,res)=>{
  const r=one("SELECT r.*,u.name,e.title,e.subject FROM results r JOIN users u ON u.id=r.user_id JOIN exams e ON e.id=r.exam_id WHERE r.id=?",[req.params.id]);
  if(!r)return res.status(404).send("Hasil tidak ditemukan.");
  const ans=JSON.parse(r.answers);
  res.send(page("Detail hasil siswa",`<p>${esc(r.name)} · ${esc(r.title)} · ${esc(r.subject)}</p><h2>Nilai ${r.score}</h2>${ans.map((a,i)=>`<article class="panel"><b>${i+1}. ${esc(a.question)}</b><p>Jawaban: ${esc(a.selected||"Kosong")} · ${a.correct?"Benar":"Salah"} · Kunci: ${esc(a.answer)}</p>${a.explanation?`<p>${esc(a.explanation)}</p>`:""}</article>`).join("")}<a href="/admin/results">Kembali</a>`,current(req)));
});

// ============================================================
// REST API untuk aplikasi Android Kotlin (CBT Android v1)
// Semua endpoint mengembalikan JSON dan memakai session cookie.
// ============================================================
function apiOk(res, data = {}, status = 200) {
  return res.status(status).json({ success: true, data });
}
function apiError(res, status, message) {
  return res.status(status).json({ success: false, message });
}
function requireApiAuth(role) {
  return (req, res, next) => {
    const user = current(req);
    if (!user) return apiError(res, 401, "Silakan login terlebih dahulu.");
    if (role && user.role !== role) return apiError(res, 403, "Akses ditolak.");
    next();
  };
}
function publicUser(user) {
  return {
    id: user.id, username: user.username, name: user.name,
    role: user.role, class_name: user.class_name || ""
  };
}
function publicExam(exam) {
  return {
    id: exam.id, title: exam.title, subject: exam.subject,
    description: exam.description || "", class_name: exam.class_name || "",
    duration: exam.duration, starts_at: exam.starts_at || "",
    ends_at: exam.ends_at || "", active: !!exam.active,
    show_score: !!exam.show_score, show_review: !!exam.show_review,
    show_key: !!exam.show_key, created_at: exam.created_at
  };
}
function examAvailability(exam) {
  const now = Date.now();
  const start = exam.starts_at ? new Date(exam.starts_at).getTime() : 0;
  const end = exam.ends_at ? new Date(exam.ends_at).getTime() : Infinity;
  return now >= start && now <= end;
}

app.get("/api/v1/health", (req, res) => apiOk(res, {
  app: "CBT-V2", api_version: "1.0.0", status: "online",
  server_time: new Date().toISOString()
}));

app.post("/api/v1/auth/login", (req, res) => {
  const username = String(req.body.username || "").trim();
  const password = String(req.body.password || "");
  const role = String(req.body.role || "student");
  if (!username || !password || !["admin", "student"].includes(role))
    return apiError(res, 400, "Username, password, dan role wajib diisi dengan benar.");
  const user = one("SELECT * FROM users WHERE username=? AND role=?", [username, role]);
  if (!user || !bcrypt.compareSync(password, user.password))
    return apiError(res, 401, "Username atau password salah.");
  req.session.regenerate(err => {
    if (err) return apiError(res, 500, "Gagal membuat sesi login.");
    req.session.user = {
      id: user.id, username: user.username, name: user.name,
      role: user.role, class_name: user.class_name || ""
    };
    req.session.save(saveErr => {
      if (saveErr) return apiError(res, 500, "Gagal menyimpan sesi login.");
      return apiOk(res, { user: publicUser(req.session.user) });
    });
  });
});

app.post("/api/v1/auth/logout", requireApiAuth(), (req, res) => {
  req.session.destroy(err => {
    if (err) return apiError(res, 500, "Gagal mengakhiri sesi.");
    res.clearCookie("connect.sid");
    return apiOk(res, { message: "Berhasil logout." });
  });
});

app.get("/api/v1/auth/me", requireApiAuth(), (req, res) =>
  apiOk(res, { user: publicUser(current(req)) }));

app.get("/api/v1/student/exams", requireApiAuth("student"), (req, res) => {
  const user = one("SELECT * FROM users WHERE id=?", [current(req).id]);
  const exams = rows("SELECT * FROM exams WHERE active=1 ORDER BY id DESC")
    .filter(exam => !exam.class_name || exam.class_name === user.class_name)
    .map(exam => {
      const result = one("SELECT id,score,total,submitted_at FROM results WHERE user_id=? AND exam_id=?", [user.id, exam.id]);
      return {
        ...publicExam(exam), available: examAvailability(exam),
        completed: !!result,
        result: result ? { id: result.id, score: result.score, total: result.total, submitted_at: result.submitted_at } : null,
        question_count: one("SELECT COUNT(*) AS count FROM questions WHERE exam_id=?", [exam.id]).count
      };
    });
  return apiOk(res, { exams });
});

app.post("/api/v1/student/exams/:id/start", requireApiAuth("student"), (req, res) => {
  const exam = one("SELECT * FROM exams WHERE id=? AND active=1", [req.params.id]);
  if (!exam) return apiError(res, 404, "Ujian tidak tersedia.");
  const user = one("SELECT * FROM users WHERE id=?", [current(req).id]);
  if (exam.class_name && exam.class_name !== user.class_name)
    return apiError(res, 403, "Ujian bukan untuk kelas Anda.");
  if (!examAvailability(exam)) return apiError(res, 403, "Ujian belum dibuka atau jadwal telah berakhir.");
  if (one("SELECT id FROM results WHERE user_id=? AND exam_id=?", [user.id, exam.id]))
    return apiError(res, 409, "Ujian sudah pernah dikerjakan.");
  const questions = rows("SELECT id,question,a,b,c,d,e FROM questions WHERE exam_id=? ORDER BY id", [exam.id]);
  if (!questions.length) return apiError(res, 400, "Ujian belum memiliki soal.");
  req.session.examStarted = req.session.examStarted || {};
  const key = exam.id + ":" + user.id;
  if (!req.session.examStarted[key]) req.session.examStarted[key] = Date.now();
  const startedAt = req.session.examStarted[key];
  const remainingSeconds = Math.max(0, exam.duration * 60 - Math.floor((Date.now() - startedAt) / 1000));
  return apiOk(res, {
    exam: publicExam(exam), started_at: new Date(startedAt).toISOString(),
    remaining_seconds: remainingSeconds,
    questions: questions.map(q => ({
      id: q.id, question: q.question,
      options: { A: q.a, B: q.b, C: q.c, D: q.d, ...(q.e ? { E: q.e } : {}) }
    }))
  });
});

app.post("/api/v1/student/exams/:id/submit", requireApiAuth("student"), (req, res) => {
  const exam = one("SELECT * FROM exams WHERE id=?", [req.params.id]);
  const user = one("SELECT * FROM users WHERE id=?", [current(req).id]);
  if (!exam) return apiError(res, 404, "Ujian tidak ditemukan.");
  if (one("SELECT id FROM results WHERE user_id=? AND exam_id=?", [user.id, exam.id]))
    return apiError(res, 409, "Ujian sudah dikirim sebelumnya.");
  const key = exam.id + ":" + user.id;
  const startedAt = req.session.examStarted && req.session.examStarted[key];
  if (!startedAt) return apiError(res, 400, "Sesi ujian tidak ditemukan. Tekan mulai ujian terlebih dahulu.");
  const elapsed = Math.floor((Date.now() - startedAt) / 1000);
  if (elapsed > exam.duration * 60 + 15) return apiError(res, 408, "Waktu ujian telah habis.");
  const submitted = req.body.answers;
  if (!submitted || typeof submitted !== "object" || Array.isArray(submitted))
    return apiError(res, 400, "Format jawaban tidak valid. Gunakan objek answers.");
  const questions = rows("SELECT * FROM questions WHERE exam_id=? ORDER BY id", [exam.id]);
  if (!questions.length) return apiError(res, 400, "Ujian tidak memiliki soal.");
  let correct = 0;
  const answerDetails = questions.map(q => {
    const selected = String(submitted[q.id] || "").toUpperCase();
    const isCorrect = selected === q.answer;
    if (isCorrect) correct++;
    return {
      question: q.question, selected, answer: q.answer, correct: isCorrect,
      options: { A: q.a, B: q.b, C: q.c, D: q.d, E: q.e }, explanation: q.explanation
    };
  });
  const score = Math.round(correct / questions.length * 100);
  try {
    run("INSERT INTO results(user_id,exam_id,score,total,answers) VALUES(?,?,?,?,?)",
      [user.id, exam.id, score, questions.length, JSON.stringify(answerDetails)]);
    saveDb();
    delete req.session.examStarted[key];
    log(`API: ujian ${exam.id} diselesaikan oleh siswa ${user.id}`);
    return apiOk(res, { score, correct, total: questions.length, result_message: "Jawaban berhasil dikirim." }, 201);
  } catch (err) {
    return apiError(res, 409, "Jawaban sudah pernah dikirim atau gagal disimpan.");
  }
});

app.get("/api/v1/student/results", requireApiAuth("student"), (req, res) => {
  const results = rows(`SELECT r.id,r.score,r.total,r.submitted_at,e.title,e.subject,e.show_score,e.show_review,e.show_key
    FROM results r JOIN exams e ON e.id=r.exam_id WHERE r.user_id=? ORDER BY r.submitted_at DESC`, [current(req).id]);
  return apiOk(res, { results: results.map(r => ({
    id: r.id, score: r.show_score ? r.score : null, total: r.total,
    submitted_at: r.submitted_at, title: r.title, subject: r.subject,
    show_score: !!r.show_score, show_review: !!r.show_review, show_key: !!r.show_key
  })) });
});

app.get("/api/v1/student/results/:id", requireApiAuth("student"), (req, res) => {
  const result = one(`SELECT r.*,e.title,e.subject,e.show_score,e.show_review,e.show_key
    FROM results r JOIN exams e ON e.id=r.exam_id WHERE r.id=? AND r.user_id=?`, [req.params.id, current(req).id]);
  if (!result) return apiError(res, 404, "Hasil ujian tidak ditemukan.");
  const details = JSON.parse(result.answers);
  return apiOk(res, { result: {
    id: result.id, title: result.title, subject: result.subject,
    score: result.show_score ? result.score : null, total: result.total,
    submitted_at: result.submitted_at,
    answers: result.show_review ? details.map(item => ({
      question: item.question, selected: item.selected, correct: item.correct,
      answer: result.show_key ? item.answer : null,
      explanation: item.explanation,
      options: item.options
    })) : []
  } });
});

// Endpoint admin untuk dashboard, pembuatan ujian, dan pengelolaan akun.
app.get("/api/v1/admin/dashboard", requireApiAuth("admin"), (req, res) => {
  const exams = rows(`SELECT e.*,(SELECT COUNT(*) FROM questions q WHERE q.exam_id=e.id) AS question_count
    FROM exams e ORDER BY e.id DESC`).map(publicExam);
  const users = one("SELECT COUNT(*) AS count FROM users WHERE role='student'").count;
  const results = one("SELECT COUNT(*) AS count FROM results").count;
  return apiOk(res, { exams, student_count: users, result_count: results });
});

app.post("/api/v1/admin/exams", requireApiAuth("admin"), (req, res) => {
  const b = req.body || {};
  const title = String(b.title || "").trim();
  const subject = String(b.subject || "").trim();
  const duration = Number(b.duration || 60);
  if (!title || !subject || !Number.isInteger(duration) || duration < 1 || duration > 600)
    return apiError(res, 400, "Judul, mata pelajaran, dan durasi 1-600 menit wajib diisi.");
  run(`INSERT INTO exams(title,subject,description,class_name,duration,starts_at,ends_at,show_score,show_review,show_key)
    VALUES(?,?,?,?,?,?,?,?,?,?)`, [title, subject, String(b.description || ""), String(b.class_name || ""), duration,
    String(b.starts_at || ""), String(b.ends_at || ""), b.show_score === false ? 0 : 1,
    b.show_review ? 1 : 0, b.show_key ? 1 : 0]);
  saveDb();
  const exam = one("SELECT * FROM exams WHERE id=last_insert_rowid()");
  log("API: ujian dibuat: " + title);
  return apiOk(res, { exam: publicExam(exam) }, 201);
});

app.patch("/api/v1/admin/exams/:id", requireApiAuth("admin"), (req, res) => {
  const exam = one("SELECT * FROM exams WHERE id=?", [req.params.id]);
  if (!exam) return apiError(res, 404, "Ujian tidak ditemukan.");
  const b = req.body || {};
  const value = (key, fallback) => b[key] === undefined ? fallback : b[key];
  const duration = Number(value("duration", exam.duration));
  if (!Number.isInteger(duration) || duration < 1 || duration > 600)
    return apiError(res, 400, "Durasi harus 1-600 menit.");
  run(`UPDATE exams SET title=?,subject=?,description=?,class_name=?,duration=?,starts_at=?,ends_at=?,
    active=?,show_score=?,show_review=?,show_key=? WHERE id=?`, [
    String(value("title", exam.title)).trim(), String(value("subject", exam.subject)).trim(),
    String(value("description", exam.description)), String(value("class_name", exam.class_name)), duration,
    String(value("starts_at", exam.starts_at)), String(value("ends_at", exam.ends_at)),
    value("active", !!exam.active) ? 1 : 0, value("show_score", !!exam.show_score) ? 1 : 0,
    value("show_review", !!exam.show_review) ? 1 : 0, value("show_key", !!exam.show_key) ? 1 : 0, exam.id
  ]);
  saveDb();
  return apiOk(res, { exam: publicExam(one("SELECT * FROM exams WHERE id=?", [exam.id])) });
});

app.delete("/api/v1/admin/exams/:id", requireApiAuth("admin"), (req, res) => {
  const exam = one("SELECT id FROM exams WHERE id=?", [req.params.id]);
  if (!exam) return apiError(res, 404, "Ujian tidak ditemukan.");
  run("DELETE FROM results WHERE exam_id=?", [exam.id]);
  run("DELETE FROM questions WHERE exam_id=?", [exam.id]);
  run("DELETE FROM exams WHERE id=?", [exam.id]);
  saveDb();
  return apiOk(res, { message: "Ujian dan data terkait berhasil dihapus." });
});

app.get("/api/v1/admin/exams/:id", requireApiAuth("admin"), (req, res) => {
  const exam = one("SELECT * FROM exams WHERE id=?", [req.params.id]);
  if (!exam) return apiError(res, 404, "Ujian tidak ditemukan.");
  const questions = rows("SELECT id,question,a,b,c,d,e,answer,explanation FROM questions WHERE exam_id=? ORDER BY id", [exam.id]);
  return apiOk(res, { exam: publicExam(exam), questions: questions.map(q => ({
    id: q.id, question: q.question,
    options: { A: q.a, B: q.b, C: q.c, D: q.d, E: q.e },
    answer: q.answer, explanation: q.explanation
  })) });
});

app.post("/api/v1/admin/exams/:id/questions", requireApiAuth("admin"), (req, res) => {
  const exam = one("SELECT id FROM exams WHERE id=?", [req.params.id]);
  if (!exam) return apiError(res, 404, "Ujian tidak ditemukan.");
  const b = req.body || {};
  const question = String(b.question || "").trim();
  const options = b.options || {};
  const answer = String(b.answer || "").toUpperCase();
  if (!question || !options.A || !options.B || !options.C || !options.D || !/^[A-E]$/.test(answer) || !options[answer])
    return apiError(res, 400, "Soal, pilihan A-D, dan kunci jawaban yang valid wajib diisi.");
  run(`INSERT INTO questions(exam_id,question,a,b,c,d,e,answer,explanation) VALUES(?,?,?,?,?,?,?,?,?)`, [
    exam.id, question, String(options.A), String(options.B), String(options.C), String(options.D),
    String(options.E || ""), answer, String(b.explanation || "")
  ]);
  saveDb();
  return apiOk(res, { question_id: one("SELECT last_insert_rowid() AS id").id }, 201);
});

app.get("/api/v1/admin/results", requireApiAuth("admin"), (req, res) => {
  const results = rows(`SELECT r.id,r.score,r.total,r.submitted_at,u.name,u.username,e.title,e.subject
    FROM results r JOIN users u ON u.id=r.user_id JOIN exams e ON e.id=r.exam_id ORDER BY r.submitted_at DESC`);
  return apiOk(res, { results });
});

app.get("/api/v1/admin/users", requireApiAuth("admin"), (req, res) => {
  const users = rows("SELECT id,username,name,role,class_name,created_at FROM users ORDER BY role,name");
  return apiOk(res, { users });
});

app.post("/api/v1/admin/users", requireApiAuth("admin"), (req, res) => {
  const b = req.body || {};
  const name = String(b.name || "").trim();
  const username = String(b.username || "").trim();
  const password = String(b.password || "");
  const role = String(b.role || "student");
  if (!name || !username || password.length < 6 || !["admin", "student"].includes(role))
    return apiError(res, 400, "Nama, username, password minimal 6 karakter, dan role valid wajib diisi.");
  try {
    run("INSERT INTO users(username,password,name,role,class_name) VALUES(?,?,?,?,?)", [
      username, bcrypt.hashSync(password, 10), name, role, String(b.class_name || "")
    ]);
    saveDb();
    return apiOk(res, { user: publicUser(one("SELECT * FROM users WHERE username=?", [username])) }, 201);
  } catch (err) {
    return apiError(res, 409, "Username sudah digunakan.");
  }
});

app.listen(PORT,"0.0.0.0",()=>{console.log(`CBT berjalan di http://localhost:${PORT}`);log("Server CBT v2.0.0 dimulai");});
