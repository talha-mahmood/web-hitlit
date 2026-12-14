package pk.hitlit.share

import android.content.ClipData
import android.content.Intent
import android.net.Uri
import androidx.core.content.FileProvider
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File

// Android's share sheet for an image WITH a caption (e.g. the match summary
// PNG + a link to the match). React Native's Share API can't attach a file
// on Android and expo-sharing can't add text, so this sends one ACTION_SEND
// carrying both EXTRA_STREAM (the image) and EXTRA_TEXT (the caption/link).
//
// The image is exposed through expo-sharing's own FileProvider
// ("<package>.SharingFileProvider", which already covers the app's cache and
// files dirs where react-native-view-shot writes its PNGs) — no extra
// provider or manifest entry needed.
class HitLitShareModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("HitLitShare")

    AsyncFunction("shareImageWithText") { fileUrl: String, text: String, dialogTitle: String? ->
      val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
      val path = Uri.parse(fileUrl).path ?: throw IllegalArgumentException("Invalid file url: $fileUrl")
      val file = File(path)
      if (!file.exists()) throw IllegalArgumentException("File not found: $path")

      val contentUri = FileProvider.getUriForFile(
        context,
        context.applicationInfo.packageName + ".SharingFileProvider",
        file
      )
      val send = Intent(Intent.ACTION_SEND).apply {
        type = "image/png"
        putExtra(Intent.EXTRA_STREAM, contentUri)
        putExtra(Intent.EXTRA_TEXT, text)
        // ClipData lets the chooser show the image preview and carries the
        // read grant through to whichever app the user picks.
        clipData = ClipData.newRawUri(null, contentUri)
        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
      }
      val chooser = Intent.createChooser(send, dialogTitle).apply {
        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
      }
      appContext.throwingActivity.startActivity(chooser)
    }.runOnQueue(Queues.MAIN)
  }
}
