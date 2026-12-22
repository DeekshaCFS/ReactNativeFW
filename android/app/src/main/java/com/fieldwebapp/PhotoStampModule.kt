package com.fieldwebapp

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Matrix
import android.graphics.Typeface
import android.media.ExifInterface
import android.net.Uri
import android.text.Layout
import android.text.StaticLayout
import android.text.TextPaint
import android.util.Base64
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.uimanager.ViewManager
import java.io.ByteArrayOutputStream
import java.io.File
import java.util.UUID

/** Writes date, address and source on a photo. Same name and method as ios/FWNative. */
class PhotoStampModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    override fun getName() = "FWNative"

    @ReactMethod
    fun stamp(uri: String, text: String, promise: Promise) {
        Thread {
            try {
                val photo = upright(Uri.parse(uri))
                draw(photo, text)

                val output = ByteArrayOutputStream()
                photo.compress(Bitmap.CompressFormat.JPEG, 70, output)
                photo.recycle()
                val jpeg = output.toByteArray()
                val name = "stamp_${UUID.randomUUID()}.jpg"
                val file = File(reactContext.cacheDir, name).apply { writeBytes(jpeg) }

                promise.resolve(Arguments.createMap().apply {
                    putString("uri", Uri.fromFile(file).toString())
                    putString("base64", Base64.encodeToString(jpeg, Base64.NO_WRAP))
                    putString("fileName", name)
                    putInt("fileSize", jpeg.size)
                    putString("type", "image/jpeg")
                })
            } catch (e: Throwable) {
                // Including OutOfMemoryError: JS then keeps the original photo.
                promise.reject("stamp", e.message, e)
            }
        }.start()
    }

    private fun open(uri: Uri) =
        reactContext.contentResolver.openInputStream(uri) ?: error("Could not read the photo")

    /** A mutable copy of the photo, turned the way its EXIF data says. */
    private fun upright(uri: Uri): Bitmap {
        val options = BitmapFactory.Options().apply { inMutable = true }
        val bitmap = open(uri).use { BitmapFactory.decodeStream(it, null, options) }
            ?: error("Could not decode the photo")
        val degrees = open(uri).use {
            when (ExifInterface(it).getAttributeInt(ExifInterface.TAG_ORIENTATION, 0)) {
                ExifInterface.ORIENTATION_ROTATE_90 -> 90f
                ExifInterface.ORIENTATION_ROTATE_180 -> 180f
                ExifInterface.ORIENTATION_ROTATE_270 -> 270f
                else -> 0f
            }
        }
        if (degrees == 0f) return bitmap
        val matrix = Matrix().apply { postRotate(degrees) }
        val turned = Bitmap.createBitmap(bitmap, 0, 0, bitmap.width, bitmap.height, matrix, true)
        bitmap.recycle()
        return if (turned.isMutable) turned else turned.copy(Bitmap.Config.ARGB_8888, true)
    }

    /** White text with a black shadow over the bottom left, as the Swift app draws it. */
    private fun draw(photo: Bitmap, text: String) {
        val paint = TextPaint(TextPaint.ANTI_ALIAS_FLAG).apply {
            color = Color.WHITE
            textSize = photo.width * 0.035f
            typeface = Typeface.DEFAULT_BOLD
            setShadowLayer(4f, 2f, 2f, Color.BLACK)
        }
        val margin = photo.width * 0.025f
        val width = (photo.width - 2 * margin).toInt()
        val layout = StaticLayout.Builder.obtain(text, 0, text.length, paint, width)
            .setAlignment(Layout.Alignment.ALIGN_NORMAL)
            .build()
        Canvas(photo).apply {
            translate(margin, photo.height - layout.height - margin)
            layout.draw(this)
        }
    }
}

class PhotoStampPackage : ReactPackage {
    override fun createNativeModules(reactContext: ReactApplicationContext) =
        listOf(PhotoStampModule(reactContext))

    override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> =
        emptyList()
}
