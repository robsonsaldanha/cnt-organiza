package br.com.cntoficial.organiza.leitor

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.pm.PackageManager
import android.os.Build
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import org.json.JSONObject

/**
 * Escuta notificações SÓ dos apps de banco escolhidos pelo usuário.
 * Guarda na fila local e avisa com uma notificação própria; nada é lançado sozinho.
 */
class OuvinteNotificacoes : NotificationListenerService() {
  override fun onNotificationPosted(sbn: StatusBarNotification) {
    val pacote = sbn.packageName ?: return
    if (pacote == packageName) return
    if (pacote !in Fila.pacotes(this)) return
    val extras = sbn.notification?.extras ?: return
    val titulo = extras.getCharSequence("android.title")?.toString() ?: ""
    val texto = (extras.getCharSequence("android.bigText") ?: extras.getCharSequence("android.text"))?.toString() ?: ""
    if (texto.isBlank() || !texto.contains("R$")) return
    val item = JSONObject()
      .put("pacote", pacote)
      .put("titulo", titulo)
      .put("texto", texto)
      .put("quando", sbn.postTime)
      .put("chave", sbn.key)
    Fila.adicionar(this, item)
    LeitorNotificacoesModule.emitir(item)
    avisar(pacote, texto)
  }

  private fun avisar(pacote: String, texto: String) {
    if (Build.VERSION.SDK_INT >= 33 &&
      ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
    ) return
    val gerenciador = getSystemService(NotificationManager::class.java)
    if (Build.VERSION.SDK_INT >= 26 && gerenciador.getNotificationChannel(CANAL) == null) {
      gerenciador.createNotificationChannel(
        NotificationChannel(CANAL, "Movimentos a confirmar", NotificationManager.IMPORTANCE_DEFAULT),
      )
    }
    val valor = Regex("R\\$\\s?[\\d.]+(,\\d{1,2})?").find(texto)?.value ?: "novo movimento"
    val banco = NOMES[pacote] ?: "Banco"
    val abrir = packageManager.getLaunchIntentForPackage(packageName)?.apply {
      data = android.net.Uri.parse("cntorganiza://confirmar")
    }
    val pendente = PendingIntent.getActivity(
      this, 0, abrir, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )
    val n = NotificationCompat.Builder(this, CANAL)
      .setSmallIcon(applicationInfo.icon)
      .setContentTitle("$banco: $valor")
      .setContentText("Toque para confirmar no CNT Organiza")
      .setContentIntent(pendente)
      .setAutoCancel(true)
      .build()
    NotificationManagerCompat.from(this).notify(ID_AVISO, n)
  }

  companion object {
    private const val CANAL = "a_confirmar"
    private const val ID_AVISO = 4100
    private val NOMES = mapOf(
      "com.nu.production" to "Nubank",
      "com.itau" to "Itaú",
      "com.mercadopago.wallet" to "Mercado Pago",
      "com.c6bank.app" to "C6",
      "br.com.gabba.Caixa" to "Caixa",
      "br.gov.caixa.tem" to "Caixa Tem",
    )
  }
}
