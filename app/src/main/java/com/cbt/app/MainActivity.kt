package com.cbt.app

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.widget.ImageView
import android.os.Bundle
import android.graphics.Color
import android.graphics.Typeface
import android.view.Gravity
import android.view.View
import android.widget.*
import okhttp3.*
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.JavaNetCookieJar
import org.json.JSONObject
import java.net.CookieManager
import java.net.CookiePolicy
import java.util.concurrent.TimeUnit

class MainActivity : Activity() {
    private val cookies = CookieManager().apply { setCookiePolicy(CookiePolicy.ACCEPT_ALL) }
    private val client = OkHttpClient.Builder()
        .cookieJar(JavaNetCookieJar(cookies))
        .connectTimeout(12, TimeUnit.SECONDS)
        .readTimeout(20, TimeUnit.SECONDS)
        .build()
    private val main = android.os.Handler(android.os.Looper.getMainLooper())
    private lateinit var root: LinearLayout
    private lateinit var baseUrlInput: EditText
    private var userRole = "student"
    private var userName = ""
    private var dashboardPanel: LinearLayout? = null
    private var currentScreen = "login"
    private val logoPrefs by lazy { getSharedPreferences("cbt_branding", MODE_PRIVATE) }
    private val logoPickerRequest = 510

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        showLogin()
    }

    private fun dp(value: Int) = (value * resources.displayMetrics.density).toInt()

    private fun setupRoot() {
        root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(Color.rgb(243, 247, 252))
            setPadding(dp(22), dp(20), dp(22), dp(24))
        }
        val scroll = ScrollView(this).apply { addView(root) }
        setContentView(scroll)
    }

    private fun text(value: String, size: Float = 15f, color: Int = Color.rgb(24, 40, 62), bold: Boolean = false): TextView {
        return TextView(this).apply {
            text = value
            textSize = size
            setTextColor(color)
            if (bold) setTypeface(null, Typeface.BOLD)
            setPadding(0, dp(5), 0, dp(5))
        }
    }

    private fun field(hint: String, value: String = "", password: Boolean = false): EditText {
        return EditText(this).apply {
            this.hint = hint
            setText(value)
            textSize = 15f
            isSingleLine = true
            setPadding(dp(13), dp(10), dp(13), dp(10))
            background = android.graphics.drawable.GradientDrawable().apply {
                setColor(Color.WHITE); cornerRadius = dp(10).toFloat()
                setStroke(dp(1), Color.rgb(227, 234, 243))
            }
            if (password) inputType = 129
        }
    }

    private fun button(label: String, onClick: () -> Unit): Button = Button(this).apply {
        text = label
        isAllCaps = false
        setTextColor(Color.WHITE)
        backgroundTintList = android.content.res.ColorStateList.valueOf(Color.rgb(37, 135, 223))
        setOnClickListener { onClick() }
    }

    private fun gap(height: Int = 10) { root.addView(View(this), LinearLayout.LayoutParams(1, dp(height))) }

    private fun showLogin() {
        currentScreen = "login"
        setupRoot()
        addBrandLogo(root)
        root.gravity = Gravity.CENTER_HORIZONTAL
        root.addView(text("CBT Aplication", 12f, Color.rgb(37, 119, 183), true))
        root.addView(text("E-Ujian", 30f, Color.rgb(23, 56, 95), true))
        root.addView(text("Silakan masuk untuk melanjutkan ke aplikasi CBT E-Ujian.", 13f, Color.rgb(113, 128, 150)))
        gap(18)
        root.addView(text("Login", 21f, Color.rgb(24, 40, 62), true))
        root.addView(text("Masukkan akun yang telah terdaftar", 12f, Color.rgb(113, 128, 150)))
        gap(12)
        root.addView(text("Alamat server API", 14f, Color.DKGRAY, true))
        baseUrlInput = field("http://127.0.0.1:3000/api/v1", "http://127.0.0.1:3000/api/v1")
        root.addView(baseUrlInput, match())
        gap(14)
        root.addView(text("Masuk sebagai", 14f, Color.DKGRAY, true))
        val role = Spinner(this)
        role.adapter = ArrayAdapter(this, android.R.layout.simple_spinner_dropdown_item, listOf("Siswa", "Admin"))
        root.addView(role, match())
        gap(10)
        val username = field("Username")
        root.addView(username, match())
        gap(10)
        val password = field("Password", password = true)
        root.addView(password, match())
        gap(18)
        root.addView(button("Masuk") {
            userRole = if (role.selectedItemPosition == 1) "admin" else "student"
            val body = JSONObject().put("username", username.text.toString().trim())
                .put("password", password.text.toString()).put("role", userRole)
            request("POST", "/auth/login", body) { result ->
                val data = result.optJSONObject("data")
                val user = data?.optJSONObject("user")
                if (user != null) {
                    userName = user.optString("name", user.optString("username"))
                    showDashboard()
                } else toast(result.optString("message", "Login gagal"))
            }
        }, match())
        gap(12)
        root.addView(text("Eksperimen aplikasi Android yang terhubung ke server CBT Node.js.", 12f, Color.GRAY))
    }

    private fun showDashboard() {
        currentScreen = "dashboard"
        setupRoot()
        addBrandLogo(root, 76)
        if (userRole == "admin") {
            root.addView(button("Pengaturan logo / favicon") { showBrandingSettings() }, match())
        }
        root.addView(text("Halo, $userName 👋", 25f, Color.rgb(23, 56, 95), true))
        root.addView(text(if (userRole == "admin") "Dashboard Admin" else "Dashboard Siswa", 15f, Color.GRAY))
        gap(16)
        root.addView(button("Muat ulang") { loadDashboard() }, match())
        gap(8)
        val content = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        dashboardPanel = content
        root.addView(content, match())
        root.addView(button("Keluar") {
            request("POST", "/auth/logout", JSONObject()) {
                cookies.cookieStore.removeAll()
                showLogin()
            }
        }, match())
        loadDashboard(content)
    }

    private fun loadDashboard(target: LinearLayout? = null) {
        val panel = target ?: dashboardPanel
        if (panel == null) return
        panel.removeAllViews()
        panel.addView(text("Memuat data...", 14f, Color.GRAY))
        val path = if (userRole == "admin") "/admin/dashboard" else "/student/exams"
        request("GET", path, null) { response ->
            panel.removeAllViews()
            val data = response.optJSONObject("data")
            if (data == null) {
                panel.addView(text(response.optString("message", "Gagal mengambil data"), 14f, Color.RED))
                return@request
            }
            if (userRole == "admin") {
                panel.addView(infoCard("Jumlah siswa", data.optInt("student_count").toString()))
                panel.addView(infoCard("Hasil ujian", data.optInt("result_count").toString()))
                val exams = data.optJSONArray("exams")
                panel.addView(text("Daftar ujian", 18f, Color.rgb(23, 56, 95), true))
                if (exams == null || exams.length() == 0) panel.addView(text("Belum ada ujian."))
                else for (i in 0 until exams.length()) {
                    val exam = exams.getJSONObject(i)
                    panel.addView(infoCard(exam.optString("title"), "${exam.optString("subject")} · ${exam.optInt("duration")} menit"))
                }
            } else {
                val exams = data.optJSONArray("exams")
                panel.addView(text("Daftar ujian", 19f, Color.rgb(23, 56, 95), true))
                if (exams == null || exams.length() == 0) panel.addView(text("Belum ada ujian tersedia."))
                else for (i in 0 until exams.length()) {
                    val exam = exams.getJSONObject(i)
                    val id = exam.optInt("id")
                    val card = LinearLayout(this).apply {
                        orientation = LinearLayout.VERTICAL
                        setPadding(dp(14), dp(10), dp(14), dp(10))
                        background = android.graphics.drawable.GradientDrawable().apply {
                            setColor(Color.WHITE); cornerRadius = dp(12).toFloat()
                            setStroke(dp(1), Color.rgb(227, 234, 243))
                        }
                    }
                    card.addView(text(exam.optString("title"), 17f, Color.rgb(24, 40, 62), true))
                    card.addView(text("${exam.optString("subject")} · ${exam.optInt("duration")} menit · ${exam.optInt("question_count")} soal", 13f, Color.GRAY))
                    val done = exam.optBoolean("completed")
                    val available = exam.optBoolean("available")
                    card.addView(text(when { done -> "Sudah dikerjakan"; available -> "Tersedia"; else -> "Belum dibuka / jadwal berakhir" }, 13f, if (done) Color.GRAY else Color.rgb(37, 135, 223)))
                    if (!done && available) card.addView(button("Mulai ujian") { startExam(id) })
                    val lp = LinearLayout.LayoutParams(-1, -2); lp.bottomMargin = dp(10)
                    panel.addView(card, lp)
                }
                panel.addView(button("Lihat hasil ujian") { loadResults(panel) }, match())
            }
        }
    }



    private fun addBrandLogo(parent: LinearLayout, sizeDp: Int = 112) {
        val image = ImageView(this).apply {
            scaleType = ImageView.ScaleType.FIT_CENTER
            val saved = logoPrefs.getString("logo_uri", null)
            if (!saved.isNullOrBlank()) {
                try { setImageURI(Uri.parse(saved)) }
                catch (_: Exception) { setImageResource(R.drawable.tutwuri_logo) }
            } else {
                setImageResource(R.drawable.tutwuri_logo)
            }
            contentDescription = "Logo CBT"
        }
        val lp = LinearLayout.LayoutParams(dp(sizeDp), dp(sizeDp)).apply {
            gravity = Gravity.CENTER_HORIZONTAL
            bottomMargin = dp(8)
        }
        parent.addView(image, lp)
    }

    private fun showBrandingSettings() {
        if (userRole != "admin") return
        currentScreen = "branding"
        setupRoot()
        addBrandLogo(root, 112)
        root.addView(text("Pengaturan Identitas", 24f, Color.rgb(23, 56, 95), true))
        root.addView(text("Atur logo yang tampil pada aplikasi CBT.", 13f, Color.rgb(113, 128, 150)))
        gap(16)
        root.addView(button("Pilih logo dari perangkat") { chooseLogo() }, match())
        gap(8)
        root.addView(button("Pulihkan logo Tut Wuri Handayani") { resetLogo() }, match())
        gap(8)
        root.addView(button("Kembali ke dashboard") { showDashboard() }, match())
    }

    private fun chooseLogo() {
        val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
            addCategory(Intent.CATEGORY_OPENABLE)
            type = "image/*"
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION)
        }
        startActivityForResult(intent, logoPickerRequest)
    }

    private fun resetLogo() {
        logoPrefs.edit().remove("logo_uri").apply()
        toast("Logo Tut Wuri bawaan digunakan kembali")
        if (currentScreen == "dashboard" || currentScreen == "branding") showDashboard() else showLogin()
    }

    @Deprecated("Deprecated by Android, retained for compatibility with the project's minimal dependencies")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode != logoPickerRequest || resultCode != RESULT_OK) return
        val uri = data?.data ?: return
        try {
            contentResolver.takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION)
        } catch (_: SecurityException) { }
        logoPrefs.edit().putString("logo_uri", uri.toString()).apply()
        toast("Logo aplikasi berhasil diganti")
        if (currentScreen == "dashboard" || currentScreen == "branding") showDashboard() else showLogin()
    }

    private fun startExam(examId: Int) {
        request("POST", "/student/exams/$examId/start", JSONObject()) { response ->
            val data = response.optJSONObject("data")
            if (data == null) {
                toast(response.optString("message", "Gagal memulai ujian"))
                return@request
            }
            showExam(examId, data)
        }
    }

    private fun showExam(examId: Int, data: JSONObject) {
        setupRoot()
        val exam = data.optJSONObject("exam") ?: JSONObject()
        val questions = data.optJSONArray("questions") ?: org.json.JSONArray()
        val answers = JSONObject()
        root.addView(text(exam.optString("title", "Ujian"), 23f, Color.rgb(23, 56, 95), true))
        root.addView(text("Waktu tersisa: ${data.optInt("remaining_seconds") / 60} menit", 14f, Color.GRAY))
        gap(12)
        for (i in 0 until questions.length()) {
            val q = questions.getJSONObject(i)
            val qid = q.optInt("id")
            val card = LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL
                setPadding(dp(14), dp(12), dp(14), dp(12))
                background = android.graphics.drawable.GradientDrawable().apply {
                    setColor(Color.WHITE); cornerRadius = dp(12).toFloat()
                    setStroke(dp(1), Color.rgb(227, 234, 243))
                }
            }
            card.addView(text("${i + 1}. ${q.optString("question")}", 16f, Color.rgb(24, 40, 62), true))
            val options = q.optJSONObject("options") ?: JSONObject()
            val group = RadioGroup(this).apply { orientation = RadioGroup.VERTICAL }
            for (key in listOf("A", "B", "C", "D", "E")) {
                val value = options.optString(key, "")
                if (value.isNotBlank()) {
                    val radio = RadioButton(this).apply {
                        text = "$key. $value"
                        textSize = 14f
                        setTextColor(Color.DKGRAY)
                        tag = key
                    }
                    group.addView(radio)
                }
            }
            group.setOnCheckedChangeListener { g, checkedId ->
                val selected = g.findViewById<RadioButton>(checkedId)
                if (selected != null) answers.put(qid.toString(), selected.tag.toString())
            }
            card.addView(group)
            val lp = LinearLayout.LayoutParams(-1, -2); lp.bottomMargin = dp(12)
            root.addView(card, lp)
        }
        root.addView(button("Kirim jawaban", onClick = {
            android.app.AlertDialog.Builder(this)
                .setTitle("Kirim jawaban?")
                .setMessage("Pastikan jawaban sudah benar. Setelah dikirim, ujian tidak dapat diulang.")
                .setNegativeButton("Periksa lagi", null)
                .setPositiveButton("Kirim") { _, _ ->
                    request("POST", "/student/exams/$examId/submit", JSONObject().put("answers", answers)) { result ->
                        val resultData = result.optJSONObject("data")
                        if (resultData != null) {
                            setupRoot()
                            root.addView(text("Ujian selesai!", 27f, Color.rgb(23, 56, 95), true))
                            root.addView(text("Nilai: ${resultData.optInt("score")}", 23f, Color.rgb(37, 135, 223), true))
                            root.addView(text("Benar: ${resultData.optInt("correct")} dari ${resultData.optInt("total")} soal"))
                            gap(18)
                            root.addView(button("Kembali ke dashboard") { showDashboard() }, match())
                        } else toast(result.optString("message", "Gagal mengirim jawaban"))
                    }
                }.show()
        }), match())
    }

    private fun loadResults(panel: LinearLayout) {
        request("GET", "/student/results", null) { response ->
            panel.removeAllViews()
            panel.addView(text("Riwayat hasil ujian", 19f, Color.rgb(23, 56, 95), true))
            val arr = response.optJSONObject("data")?.optJSONArray("results")
            if (arr == null || arr.length() == 0) panel.addView(text("Belum ada hasil ujian."))
            else for (i in 0 until arr.length()) {
                val item = arr.getJSONObject(i)
                panel.addView(infoCard(item.optString("title"), "Nilai: ${if (item.isNull("score")) "Disembunyikan" else item.optInt("score")} · ${item.optInt("total")} soal"))
            }
            panel.addView(button("Kembali ke dashboard") { showDashboard() }, match())
        }
    }

    private fun infoCard(title: String, detail: String): View {
        val box = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(14), dp(10), dp(14), dp(10))
            background = android.graphics.drawable.GradientDrawable().apply {
                setColor(Color.WHITE); cornerRadius = dp(12).toFloat()
                setStroke(dp(1), Color.rgb(227, 234, 243))
            }
            addView(text(title, 16f, Color.rgb(24, 40, 62), true))
            addView(text(detail, 13f, Color.GRAY))
        }
        val lp = LinearLayout.LayoutParams(-1, -2); lp.bottomMargin = dp(10)
        box.layoutParams = lp
        return box
    }

    private fun request(method: String, path: String, body: JSONObject?, done: (JSONObject) -> Unit) {
        val base = if (::baseUrlInput.isInitialized) baseUrlInput.text.toString().trim().trimEnd('/') else "http://127.0.0.1:3000/api/v1"
        if (base.isBlank()) { toast("Alamat server belum diisi"); return }
        val builder = Request.Builder().url(base + path)
        if (body != null) builder.method(method, body.toString().toRequestBody("application/json; charset=utf-8".toMediaType()))
        else builder.get()
        Thread {
            val result = try {
                client.newCall(builder.build()).execute().use { response ->
                    val raw = response.body?.string().orEmpty()
                    if (raw.isBlank()) JSONObject().put("message", "Respons server kosong") else JSONObject(raw)
                }
            } catch (e: Exception) {
                JSONObject().put("message", "Tidak dapat terhubung: ${e.localizedMessage ?: "periksa alamat server"}")
            }
            main.post { done(result) }
        }.start()
    }

    private fun match() = LinearLayout.LayoutParams(-1, -2)
    private fun toast(message: String) = Toast.makeText(this, message, Toast.LENGTH_LONG).show()
}

