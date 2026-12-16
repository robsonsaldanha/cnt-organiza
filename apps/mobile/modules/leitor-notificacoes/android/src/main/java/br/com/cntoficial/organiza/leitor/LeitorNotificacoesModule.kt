package br.com.cntoficial.organiza.leitor

import android.content.ComponentName
import android.content.Intent
import android.provider.Settings
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import org.json.JSONObject

class LeitorNotificacoesModule : Module() {
  private val contexto get() = requireNotNull(appContext.reactContext)

  override fun definition() = ModuleDefinition {
    Name("LeitorNotificacoes")
    Events("notificacao")

    OnCreate { instancia = this@LeitorNotificacoesModule }
    OnDestroy { if (instancia === this@LeitorNotificacoesModule) instancia = null }

    /** O usuário já liberou "Acesso a notificações" para o app? */
    Function("temPermissao") {
      val habilitados = Settings.Secure.getString(contexto.contentResolver, "enabled_notification_listeners") ?: ""
      val nosso = ComponentName(contexto, OuvinteNotificacoes::class.java).flattenToString()
      habilitados.split(":").any { it == nosso }
    }

    /** Abre a tela do Android onde o usuário libera o acesso. */
    Function("abrirConfiguracao") {
      val intent = Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      contexto.startActivity(intent)
    }

    Function("definirPacotes") { pacotes: List<String> -> Fila.definirPacotes(contexto, pacotes) }

    Function("pacotes") { Fila.pacotes(contexto).toList() }

    /** Devolve e esvazia a fila de notificações capturadas. */
    Function("retirarPendentes") { Fila.retirarTodas(contexto) }

    Function("lerPendentes") { Fila.ler(contexto) }

    Function("removerPendentes") { ids: List<String> -> Fila.remover(contexto, ids) }

    Function("limparPendentes") { Fila.limpar(contexto) }
  }

  companion object {
    @Volatile private var instancia: LeitorNotificacoesModule? = null

    fun emitir(item: JSONObject) {
      instancia?.sendEvent(
        "notificacao",
        mapOf("pacote" to item.optString("pacote"), "titulo" to item.optString("titulo"), "texto" to item.optString("texto"), "quando" to item.optLong("quando")),
      )
    }
  }
}
