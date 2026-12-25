package cat.vitalai.movil

import android.animation.ValueAnimator
import android.annotation.SuppressLint
import android.app.Activity
import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.PorterDuff
import android.graphics.PorterDuffXfermode
import android.graphics.RadialGradient
import android.graphics.Shader
import android.graphics.Typeface
import android.util.TypedValue
import android.view.View
import android.view.ViewGroup
import android.view.animation.AccelerateInterpolator
import android.view.animation.LinearInterpolator
import android.view.animation.PathInterpolator

/**
 * La pantalla de inicio de la web (web-app/src/components/splash-screen.tsx), con sus mismos
 * tiempos: sigue a la del sistema con el logo ya puesto, una chispa recorre la línea, el logo
 * late, sube el nombre y «ai» llega detrás. Sin animaciones en el móvil, se ve quieta.
 */
@SuppressLint("ViewConstructor")
class SplashView private constructor(context: Context, private val animated: Boolean) : View(context) {
    companion object {
        private const val TOTAL_MS = 1700L
        private const val FADE_MS = 300L
        private val BACKGROUND = Color.parseColor("#020617")
        private val FROM = Color.parseColor("#2563EB")
        private val TO = Color.parseColor("#0E7490")

        /** Vértices de la línea (en dp, el logo mide 128) y cuándo pasa la chispa (0–1). */
        private val TRAVEL = listOf(
            Triple(0f, 10.67f, 64f),
            Triple(0.0678f, 26.67f, 64f),
            Triple(0.1494f, 37.33f, 48f),
            Triple(0.3855f, 53.33f, 101.33f),
            Triple(0.7147f, 74.67f, 26.67f),
            Triple(0.8869f, 90.67f, 64f),
            Triple(1f, 117.33f, 64f),
        )

        /** La pone encima de todo, también de las barras del sistema, y se quita sola. */
        fun show(activity: Activity) {
            val window = activity.window
            val statusColor = window.statusBarColor
            val navigationColor = window.navigationBarColor
            val flags = window.decorView.systemUiVisibility
            window.statusBarColor = BACKGROUND
            window.navigationBarColor = BACKGROUND
            window.decorView.systemUiVisibility =
                flags and (View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR or View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR).inv()

            val view = SplashView(activity, ValueAnimator.areAnimatorsEnabled())
            (window.decorView as ViewGroup).addView(view, ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
            view.postDelayed({
                window.statusBarColor = statusColor
                window.navigationBarColor = navigationColor
                window.decorView.systemUiVisibility = flags
                view.animate().alpha(0f).scaleX(1.06f).scaleY(1.06f)
                    .setDuration(FADE_MS).setInterpolator(AccelerateInterpolator())
                    .withEndAction { (view.parent as? ViewGroup)?.removeView(view) }
            }, TOTAL_MS)
        }
    }

    private val density = resources.displayMetrics.density
    private var elapsed = if (animated) 0f else TOTAL_MS.toFloat()

    private fun sp(value: Float) = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_SP, value, resources.displayMetrics)

    /** El logo, en sus 24 unidades. */
    private val logo = Path().apply {
        moveTo(2f, 12f)
        rLineTo(3f, 0f)
        rLineTo(2f, -3f)
        rLineTo(3f, 10f)
        rLineTo(4f, -14f)
        rLineTo(3f, 7f)
        rLineTo(5f, 0f)
    }
    private val line = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeWidth = 2.5f
        strokeCap = Paint.Cap.ROUND
        strokeJoin = Paint.Join.ROUND
        shader = LinearGradient(2f, 0f, 22f, 0f, FROM, TO, Shader.TileMode.CLAMP)
    }
    private val glow = halo(28f, intArrayOf(0x7338BDF8, 0x2638BDF8, 0x0038BDF8), floatArrayOf(0f, 0.4f, 0.7f))
    private val spark = halo(
        16f,
        intArrayOf(0xFFF0F9FF.toInt(), 0xFFE0F2FE.toInt(), 0xCC7DD3FC.toInt(), 0x007DD3FC),
        floatArrayOf(0f, 0.3f, 0.5f, 0.72f),
    ).apply { xfermode = PorterDuffXfermode(PorterDuff.Mode.SRC_ATOP) } // Solo se ilumina el trazo.

    private val vital = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        textSize = sp(36f)
        typeface = Typeface.create(Typeface.DEFAULT, 900, false)
        letterSpacing = -0.05f
    }
    private val badge = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = TO }
    private val ai = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.WHITE
        textSize = sp(20f)
        typeface = Typeface.create(Typeface.DEFAULT, 700, false)
        letterSpacing = -0.05f
    }

    private val rise = PathInterpolator(0.16f, 1f, 0.3f, 1f)
    private val pop = PathInterpolator(0.34f, 1.56f, 0.64f, 1f)
    private val beat = PathInterpolator(0.3f, 0f, 0.3f, 1f)

    init {
        // No deja tocar lo que hay debajo.
        isClickable = true
        contentDescription = "Vitalai"
        if (animated) {
            ValueAnimator.ofFloat(0f, TOTAL_MS.toFloat()).apply {
                duration = TOTAL_MS
                interpolator = LinearInterpolator()
                addUpdateListener {
                    elapsed = it.animatedValue as Float
                    invalidate()
                }
                start()
            }
        }
    }

    private fun halo(radius: Float, colors: IntArray, stops: FloatArray) = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        shader = RadialGradient(0f, 0f, radius, colors, stops, Shader.TileMode.CLAMP)
    }

    /** Cuánto va de un tramo que empieza en `start` ms y dura `length`. */
    private fun part(start: Float, length: Float) = ((elapsed - start) / length).coerceIn(0f, 1f)

    override fun onDraw(canvas: Canvas) {
        canvas.drawColor(BACKGROUND)
        val cx = width / 2f
        val cy = height / 2f

        val beating = part(620f, 380f)
        val up = if (beating < 0.4f) beat.getInterpolation(beating / 0.4f) else 1f - beat.getInterpolation((beating - 0.4f) / 0.6f)
        canvas.save()
        canvas.scale(1f + 0.07f * up, 1f + 0.07f * up, cx, cy)
        // En dp, con el origen en la esquina del logo.
        canvas.translate(cx - 64 * density, cy - 64 * density)
        canvas.scale(density, density)
        drawLogo(canvas)
        canvas.restore()

        drawName(canvas, cx, cy + 100 * density)
    }

    private fun drawLogo(canvas: Canvas) {
        val at = part(50f, 950f)
        val light = if (animated) minOf(1f, at / 0.1f, (1f - at) / 0.15f).coerceAtLeast(0f) else 0f
        val next = TRAVEL.indexOfFirst { it.first >= at }.coerceAtLeast(1)
        val (t0, x0, y0) = TRAVEL[next - 1]
        val (t1, x1, y1) = TRAVEL[next]
        val step = (at - t0) / (t1 - t0)
        val x = x0 + (x1 - x0) * step
        val y = y0 + (y1 - y0) * step

        // El halo, fuera de la capa: la chispa solo se recorta con la línea.
        glowAt(canvas, x, y, light)
        val layer = canvas.saveLayer(-32f, -32f, 160f, 160f, null)
        canvas.save()
        canvas.scale(128 / 24f, 128 / 24f)
        canvas.drawPath(logo, line)
        canvas.restore()
        if (light > 0f) {
            spark.alpha = (light * 255).toInt()
            canvas.translate(x, y)
            canvas.drawCircle(0f, 0f, 16f, spark)
            canvas.translate(-x, -y)
        }
        canvas.restoreToCount(layer)
    }

    private fun glowAt(canvas: Canvas, x: Float, y: Float, light: Float) {
        if (light <= 0f) return
        glow.alpha = (light * 255).toInt()
        canvas.save()
        canvas.translate(x, y)
        canvas.drawCircle(0f, 0f, 28f, glow)
        canvas.restore()
    }

    private fun drawName(canvas: Canvas, cx: Float, middle: Float) {
        val name = vital.measureText("Vital")
        val badgeWidth = ai.measureText("ai") + 20 * density
        val left = cx - (name + 4 * density + badgeWidth) / 2
        val baseline = middle - (vital.ascent() + vital.descent()) / 2

        val risen = rise.getInterpolation(part(900f, 500f))
        vital.shader = LinearGradient(left, 0f, left + name, 0f, FROM, TO, Shader.TileMode.CLAMP)
        vital.alpha = (risen * 255).toInt()
        canvas.drawText("Vital", left, baseline + 10 * density * (1 - risen), vital)

        val shown = part(1020f, 450f)
        if (shown <= 0f) return
        val popped = pop.getInterpolation(shown)
        val x = left + name + 4 * density
        val half = (ai.textSize + 12 * density) / 2
        val alpha = (popped.coerceIn(0f, 1f) * 255).toInt()
        badge.alpha = alpha
        ai.alpha = alpha
        canvas.save()
        canvas.translate(0f, 6 * density * (1 - popped))
        canvas.scale(0.8f + 0.2f * popped, 0.8f + 0.2f * popped, x + badgeWidth / 2, middle)
        canvas.drawRoundRect(x, middle - half, x + badgeWidth, middle + half, 4 * density, 4 * density, badge)
        canvas.drawText("ai", x + 8 * density, middle - (ai.ascent() + ai.descent()) / 2, ai)
        canvas.restore()
    }
}
