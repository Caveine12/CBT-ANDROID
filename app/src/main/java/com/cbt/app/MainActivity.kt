package com.cbt.app

import android.app.Activity
import android.app.AlertDialog
import android.graphics.Color
import android.graphics.Typeface
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.widget.*
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.nio.charset.Charset
import java.util.Locale
import kotlin.concurrent.thread

class MainActivity : Activity() {
    private val prefs by lazy { getSharedPreferences("cbt_native", MODE_PRIVATE) }
    private var baseUrl = ""
    private var cookie = ""
    private lateinit var root: LinearLayout
    private val blue = Color.rgb(16, 47, 92)
    private val accent = Color.rgb(37, 135, 223)
    private val pale = Color.rgb(241, 246, 252)
    private val handler = Handler(Looper.getMainLooper())
    private var timer: Runnable? = null
    private var examId = ""
    private var examTitle = ""
    private var questions = JSONArray()
    private var answers = linkedMapOf<String, String>()
    private var questionIndex = 0
    private var remainingSeconds = 0
    private var questionArea: LinearLayout? = null
    private var timerText: TextView? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        baseUrl = prefs.getString("server_url", BuildConfig.CBT_START_URL)?.trimEnd('/') ?: BuildConfig.CBT_START_URL
        cookie = prefs.getString("session_cookie", "") ?: ""
        window.statusBarColor = blue
        window.navigationBarColor = blue
        window.decorView.systemUiVisibility = 0
        if (cookie.isBlank()) showLogin() else checkSession()
    }

    private fun dp(v: Int) = (v * resources.displayMetrics.density).toInt()
    private fun text(value: String, size: Float = 14f, color: Int = Color.DKGRAY, bold: Boolean = false): TextView =
        TextView(this).apply { text = value; textSize = size; setTextColor(color); if (bold) setTypeface(null, Typeface.BOLD) }
    private fun button(label: String, action: () -> Unit, filled: Boolean = true): Button = Button(this).apply {
        text = label; isAllCaps = false; textSize = 14f; setOnClickListener { action() }
        if (filled) { setBackgroundColor(accent); setTextColor(Color.WHITE) } else { setTextColor(blue) }
        minHeight = dp(44); minimumHeight = dp(44)
    }
    private fun makeRoot() {
        root = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setBackgroundColor(pale) }
        setContentView(root)
    }
    private fun header(title: String, subtitle: String = "") {
        val h = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(dp(20), dp(18), dp(20), dp(18)); setBackgroundColor(blue) }
        h.addView(text("E-UJIAN", 12f, Color.rgb(176, 210, 246), true))
        h.addView(text(title, 23f, Color.WHITE, true))
        if (subtitle.isNotBlank()) h.addView(text(subtitle, 13f, Color.rgb(220, 232, 247)))
        root.addView(h)
    }
    private fun content(): LinearLayout {
        val scroll = ScrollView(this)
        val body = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(dp(16), dp(16), dp(16), dp(24)) }
        scroll.addView(body)
        root.addView(scroll, LinearLayout.LayoutParams(-1, 0, 1f))
        return body
    }
    private fun card(parent: LinearLayout, title: String, detail: String = "", actionLabel: String? = null, action: (() -> Unit)? = null) {
        val box = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(dp(16), dp(14), dp(16), dp(14)); setBackgroundColor(Color.WHITE) }
        val lp = LinearLayout.LayoutParams(-1, -2); lp.bottomMargin = dp(12)
        box.addView(text(title, 16f, blue, true))
        if (detail.isNotBlank()) { val d = text(detail, 13f, Color.DKGRAY); d.setPadding(0, dp(6), 0, dp(8)); box.addView(d) }
        if (actionLabel != null && action != null) box.addView(button(actionLabel, action))
        parent.addView(box, lp)
    }
    private fun field(hintText: String, password: Boolean = false): EditText = EditText(this).apply {
        hint = hintText; textSize = 15f; setSingleLine(true); setPadding(dp(12), dp(8), dp(12), dp(8))
        if (password) inputType = android.text.InputType.TYPE_CLASS_TEXT or android.text.InputType.TYPE_TEXT_VARIATION_PASSWORD
        else inputType = android.text.InputType.TYPE_CLASS_TEXT
    }
    private fun showLogin(message: String = "") {
        stopTimer(); makeRoot(); header("Masuk ke akun", "Silakan masuk untuk mengikuti kegiatan ujian.")
        val body = content()
        if (message.isNotBlank()) body.addView(text(message, 13f, Color.RED))
        val panel = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(dp(18), dp(18), dp(18), dp(18)); setBackgroundColor(Color.WHITE) }
        body.addView(panel)
        panel.addView(text("Login", 20f, blue, true))
        val user = field("Username"); panel.addView(user)
        val pass = field("Password", true); panel.addView(pass)
        panel.addView(text("Masuk sebagai", 13f, Color.DKGRAY, true))
        val role = RadioGroup(this).apply { orientation = RadioGroup.HORIZONTAL }
        val student = RadioButton(this).apply { text = "Siswa"; id = View.generateViewId(); isChecked = true }
        val admin = RadioButton(this).apply { text = "Admin"; id = View.generateViewId() }
        role.addView(student); role.addView(admin); panel.addView(role)
        panel.addView(button("MASUK", {
            val u = user.text.toString().trim(); val p = pass.text.toString(); val r = if (admin.isChecked) "admin" else "student"
            if (u.isBlank() || p.isBlank()) { toast("Username dan password wajib diisi"); return@button }
            busy("Memeriksa akun...") {
                val data = api("POST", "/api/v1/auth/login", JSONObject().put("username", u).put("password", p).put("role", r))
                cookie = lastCookie.ifBlank { cookie }; prefs.edit().putString("session_cookie", cookie).apply()
                val who = data.getJSONObject("user")
                if (who.optString("role") == "admin") showAdmin() else showStudent(who.optString("name", u))
            }
        }))
        body.addView(button("Pengaturan alamat server", { showServerDialog() }, false))
        body.addView(text("Server: $baseUrl", 11f, Color.GRAY))
    }

    private var lastCookie = ""
    private fun api(method: String, path: String, body: JSONObject? = null): JSONObject {
        val conn = (URL(baseUrl.trimEnd('/') + path).openConnection() as HttpURLConnection)
        conn.requestMethod = method; conn.connectTimeout = 15000; conn.readTimeout = 20000
        conn.setRequestProperty("Accept", "application/json")
        conn.setRequestProperty("Content-Type", "application/json; charset=utf-8")
        if (cookie.isNotBlank()) conn.setRequestProperty("Cookie", cookie)
        if (body != null) { conn.doOutput = true; conn.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) } }
        val setCookie = conn.getHeaderField("Set-Cookie")
        if (!setCookie.isNullOrBlank()) { lastCookie = setCookie.substringBefore(';'); cookie = lastCookie }
        val code = conn.responseCode
        val stream = if (code in 200..299) conn.inputStream else conn.errorStream
        val raw = stream?.bufferedReader(Charset.forName("UTF-8"))?.use { it.readText() } ?: "{}"
        conn.disconnect()
        val json = JSONObject(raw)
        if (code !in 200..299 || !json.optBoolean("success", false)) throw Exception(json.optString("message", "Permintaan gagal ($code)"))
        return json.optJSONObject("data") ?: JSONObject()
    }
    private fun busy(label: String, task: () -> Unit) {
        val dialog = AlertDialog.Builder(this).setMessage(label).setCancelable(false).create(); dialog.show()
        thread {
            try { task(); runOnUiThread { dialog.dismiss() } }
            catch (e: Exception) { runOnUiThread { dialog.dismiss(); toast(e.message ?: "Terjadi kesalahan") } }
        }
    }
    private fun checkSession() {
        busy("Menghubungkan ke server...") {
            try {
                val data = api("GET", "/api/v1/auth/me")
                val u = data.getJSONObject("user")
                if (u.optString("role") == "admin") showAdmin() else showStudent(u.optString("name", "Siswa"))
            } catch (e: Exception) {
                cookie = ""; prefs.edit().remove("session_cookie").apply()
                runOnUiThread { showLogin("Sesi login berakhir. Silakan masuk kembali.") }
            }
        }
    }
    private fun toast(s: String) = Toast.makeText(this, s, Toast.LENGTH_LONG).show()
    private fun showServerDialog() {
        val input = field("https://alamat-server:3000").apply { setText(baseUrl) }
        AlertDialog.Builder(this).setTitle("Alamat server CBT").setMessage("Masukkan alamat dasar server, tanpa /api/v1.")
            .setView(input).setNegativeButton("Batal", null).setPositiveButton("Simpan") { _, _ ->
                var v = input.text.toString().trim().trimEnd('/')
                if (v.isNotBlank()) { if (!v.startsWith("http://") && !v.startsWith("https://")) v = "http://$v"; baseUrl = v; prefs.edit().putString("server_url", v).apply(); cookie = ""; prefs.edit().remove("session_cookie").apply(); showLogin("Alamat server diperbarui. Silakan login.") }
            }.show()
    }

    private fun showStudent(name: String) {
        makeRoot(); header("Halo, $name", "Ruang ujian siswa")
        val body = content()
        val actions = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        actions.addView(button("Ujian", { loadStudentExams(body) }), LinearLayout.LayoutParams(0, -2, 1f))
        actions.addView(button("Hasil", { loadStudentResults(body) }, false), LinearLayout.LayoutParams(0, -2, 1f))
        body.addView(actions)
        loadStudentExams(body)
        body.addView(button("Keluar", { logout() }, false))
    }
    private fun loadStudentExams(body: LinearLayout) {
        body.removeViews(1, (body.childCount - 1).coerceAtLeast(0))
        body.addView(text("Daftar ujian", 19f, blue, true))
        busy("Memuat daftar ujian...") {
            val exams = api("GET", "/api/v1/student/exams").optJSONArray("exams") ?: JSONArray()
            runOnUiThread {
                if (exams.length() == 0) card(body, "Belum ada ujian", "Ujian yang tersedia akan muncul di sini.")
                for (i in 0 until exams.length()) {
                    val e = exams.getJSONObject(i); val done = e.optBoolean("completed"); val available = e.optBoolean("available")
                    val detail = "${e.optString("subject")} • ${e.optInt("duration")} menit • ${e.optInt("question_count")} soal\n" +
                        if (done) "Sudah dikerjakan" else if (available) "Tersedia untuk dikerjakan" else "Belum dibuka / jadwal berakhir"
                    card(body, e.optString("title"), detail, if (done) "Lihat hasil" else "Mulai ujian", {
                        if (done) loadStudentResults(body) else if (available) startExam(e.optString("id"), e.optString("title")) else toast("Ujian belum tersedia")
                    })
                }
            }
        }
    }
    private fun loadStudentResults(body: LinearLayout) {
        body.removeViews(1, (body.childCount - 1).coerceAtLeast(0)); body.addView(text("Riwayat hasil", 19f, blue, true))
        busy("Memuat hasil...") {
            val arr = api("GET", "/api/v1/student/results").optJSONArray("results") ?: JSONArray()
            runOnUiThread { if (arr.length() == 0) card(body, "Belum ada hasil", "Hasil ujian yang sudah dikirim akan tampil di sini.")
                for (i in 0 until arr.length()) { val r = arr.getJSONObject(i); val score = if (r.isNull("score")) "Nilai disembunyikan" else "Nilai: ${r.optInt("score")}"; card(body, r.optString("title"), "${r.optString("subject")}\n$score • ${r.optInt("total")} soal\n${r.optString("submitted_at")}") }
            }
        }
    }
    private fun startExam(id: String, title: String) {
        busy("Menyiapkan ujian...") {
            val data = api("POST", "/api/v1/student/exams/$id/start", JSONObject())
            examId = id; examTitle = title; questions = data.optJSONArray("questions") ?: JSONArray(); answers.clear(); questionIndex = 0; remainingSeconds = data.optInt("remaining_seconds")
            runOnUiThread { showExam() }
        }
    }
    private fun showExam() {
        stopTimer(); makeRoot(); header(examTitle, "Kerjakan seluruh soal sebelum waktu habis.")
        val top = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL; setPadding(dp(16), dp(10), dp(16), dp(10)); setBackgroundColor(Color.WHITE) }
        timerText = text("Sisa waktu: --:--", 15f, blue, true); top.addView(timerText, LinearLayout.LayoutParams(0, -2, 1f)); top.addView(text("${questions.length()} soal", 13f, Color.DKGRAY)); root.addView(top)
        questionArea = content(); renderQuestion(); startTimer()
    }
    private fun renderQuestion() {
        val body = questionArea ?: return; body.removeAllViews()
        if (questions.length() == 0) { body.addView(text("Soal tidak tersedia")); return }
        val q = questions.getJSONObject(questionIndex); val qid = q.optString("id")
        body.addView(text("SOAL ${questionIndex + 1} DARI ${questions.length()}", 12f, accent, true))
        body.addView(text(q.optString("question"), 18f, blue, true).apply { setPadding(0, dp(12), 0, dp(18)) })
        val opts = q.optJSONObject("options") ?: JSONObject(); val group = RadioGroup(this).apply { orientation = RadioGroup.VERTICAL }
        for (letter in listOf("A", "B", "C", "D", "E")) if (opts.has(letter) && !opts.isNull(letter) && opts.optString(letter).isNotBlank()) {
            val rb = RadioButton(this).apply { id = View.generateViewId(); text = "$letter. ${opts.optString(letter)}"; textSize = 15f; setPadding(dp(8), dp(10), dp(8), dp(10)); tag = letter; isChecked = answers[qid] == letter }
            group.addView(rb)
        }
        group.setOnCheckedChangeListener { g, checked -> val selected = g.findViewById<RadioButton>(checked); if (selected != null) answers[qid] = selected.tag.toString() }
        body.addView(group)
        val nav = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; setPadding(0, dp(22), 0, 0) }
        nav.addView(button("Sebelumnya", { if (questionIndex > 0) { questionIndex--; renderQuestion() } }, false), LinearLayout.LayoutParams(0, -2, 1f))
        if (questionIndex < questions.length() - 1) nav.addView(button("Berikutnya", { questionIndex++; renderQuestion() }), LinearLayout.LayoutParams(0, -2, 1f))
        else nav.addView(button("KIRIM JAWABAN", { confirmSubmit() }), LinearLayout.LayoutParams(0, -2, 1f))
        body.addView(nav)
        body.addView(text("Terjawab ${answers.size} dari ${questions.length()} soal", 12f, Color.GRAY).apply { setPadding(0, dp(14), 0, 0) })
    }
    private fun startTimer() {
        timer = object : Runnable { override fun run() {
            val m = remainingSeconds / 60; val s = remainingSeconds % 60
            timerText?.text = String.format(Locale.US, "Sisa waktu: %02d:%02d", m, s)
            if (remainingSeconds <= 0) { confirmSubmit(true); return }
            remainingSeconds--; handler.postDelayed(this, 1000)
        } }; handler.post(timer!!)
    }
    private fun stopTimer() { timer?.let { handler.removeCallbacks(it) }; timer = null }
    private fun confirmSubmit(auto: Boolean = false) {
        if (!auto) AlertDialog.Builder(this).setTitle("Kirim jawaban?").setMessage("Jawaban yang sudah dikirim tidak dapat diubah.")
            .setNegativeButton("Periksa lagi", null).setPositiveButton("Kirim") { _, _ -> submitExam() }.show()
        else submitExam()
    }
    private fun submitExam() {
        stopTimer(); val obj = JSONObject(); answers.forEach { (k, v) -> obj.put(k, v) }
        busy("Mengirim jawaban...") {
            val data = api("POST", "/api/v1/student/exams/$examId/submit", JSONObject().put("answers", obj))
            runOnUiThread { makeRoot(); header("Ujian selesai", "Jawaban berhasil dikirim ke server."); val body = content(); card(body, "${data.optInt("score")} / 100", "Benar ${data.optInt("correct")} dari ${data.optInt("total")} soal"); body.addView(button("Kembali ke dashboard", { showStudent("Siswa") })) }
        }
    }

    private fun showAdmin() {
        makeRoot(); header("Dashboard admin", "Kelola ujian dan pantau hasil siswa")
        val body = content()
        busy("Memuat dashboard admin...") {
            val d = api("GET", "/api/v1/admin/dashboard")
            runOnUiThread {
                card(body, "Ringkasan", "Siswa: ${d.optInt("student_count")}\nHasil terkirim: ${d.optInt("result_count")}")
                val menu = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
                menu.addView(button("Ujian", { adminExams(body) }), LinearLayout.LayoutParams(0, -2, 1f)); menu.addView(button("Akun", { adminUsers(body) }, false), LinearLayout.LayoutParams(0, -2, 1f)); menu.addView(button("Hasil", { adminResults(body) }, false), LinearLayout.LayoutParams(0, -2, 1f)); body.addView(menu)
                body.addView(button("+ Buat ujian", { createExam() }))
                val arr = d.optJSONArray("exams") ?: JSONArray(); body.addView(text("Daftar ujian", 18f, blue, true))
                for (i in 0 until arr.length()) { val e = arr.getJSONObject(i); card(body, e.optString("title"), "${e.optString("subject")} • ${e.optInt("duration")} menit\nStatus: ${if (e.optBoolean("active")) "Aktif" else "Nonaktif"}", "Ubah status", { toggleExam(e) }) }
                body.addView(button("Keluar", { logout() }, false))
            }
        }
    }
    private fun adminExams(body: LinearLayout) { busy("Memuat ujian...") { val d = api("GET", "/api/v1/admin/dashboard"); runOnUiThread { body.removeAllViews(); body.addView(button("+ Buat ujian", { createExam() })); val a=d.optJSONArray("exams")?:JSONArray(); for(i in 0 until a.length()){val e=a.getJSONObject(i); card(body,e.optString("title"),"${e.optString("subject")} • ${e.optInt("duration")} menit",if(e.optBoolean("active"))"Nonaktifkan" else "Aktifkan"){toggleExam(e)}} } } }
    private fun toggleExam(e: JSONObject) { busy("Memperbarui ujian...") { api("PATCH", "/api/v1/admin/exams/${e.optString("id")}", JSONObject().put("active", !e.optBoolean("active"))); runOnUiThread { showAdmin() } } }
    private fun createExam() {
        val box = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(dp(18), 0, dp(18), 0) }
        val title = field("Judul ujian"); val subject = field("Mata pelajaran"); val duration = field("Durasi (menit)").apply { setText("60"); inputType=android.text.InputType.TYPE_CLASS_NUMBER }; val cls = field("Kelas (kosong = semua kelas)")
        box.addView(title); box.addView(subject); box.addView(duration); box.addView(cls)
        AlertDialog.Builder(this).setTitle("Buat ujian").setView(box).setNegativeButton("Batal",null).setPositiveButton("Simpan"){_,_->
            val t=title.text.toString().trim(); val s=subject.text.toString().trim(); val dur=duration.text.toString().toIntOrNull()?:60
            busy("Membuat ujian..."){api("POST","/api/v1/admin/exams",JSONObject().put("title",t).put("subject",s).put("duration",dur).put("class_name",cls.text.toString().trim()));runOnUiThread{showAdmin()}}
        }.show()
    }
    private fun adminUsers(body: LinearLayout) { busy("Memuat akun...") { val a=api("GET","/api/v1/admin/users").optJSONArray("users")?:JSONArray(); runOnUiThread { body.removeAllViews(); body.addView(text("Daftar akun",19f,blue,true)); for(i in 0 until a.length()){val u=a.getJSONObject(i);card(body,u.optString("name"),"@${u.optString("username")} • ${u.optString("role")} • ${u.optString("class_name")}")} } } }
    private fun adminResults(body: LinearLayout) { busy("Memuat hasil...") { val a=api("GET","/api/v1/admin/results").optJSONArray("results")?:JSONArray(); runOnUiThread { body.removeAllViews(); body.addView(text("Hasil seluruh siswa",19f,blue,true)); for(i in 0 until a.length()){val r=a.getJSONObject(i);card(body,r.optString("name"),"${r.optString("title")} • ${r.optString("subject")}\nNilai ${r.optInt("score")} / 100 • ${r.optInt("total")} soal")} } } }
    private fun logout() { busy("Keluar dari akun...") { try { api("POST", "/api/v1/auth/logout", JSONObject()) } catch (_: Exception) {}; cookie=""; prefs.edit().remove("session_cookie").apply(); runOnUiThread { showLogin("Kamu sudah keluar.") } } }

    override fun onBackPressed() {
        if (timer != null) { AlertDialog.Builder(this).setTitle("Ujian sedang berlangsung").setMessage("Kembali sekarang tidak menghentikan waktu ujian. Lanjutkan ujian?").setNegativeButton("Tetap ujian",null).setPositiveButton("Keluar ujian") { _, _ -> stopTimer(); showStudent("Siswa") }.show() }
        else AlertDialog.Builder(this).setTitle("E-Ujian").setMessage("Apa yang ingin dilakukan?").setNegativeButton("Tetap di aplikasi",null).setNeutralButton("Ubah alamat server") { _, _ -> showServerDialog() }.setPositiveButton("Keluar") { _, _ -> finish() }.show()
    }
}
