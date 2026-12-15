package br.com.cntoficial.organiza.leitor

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

/**
 * Fila local (SharedPreferences, privada do app) das notificações de banco capturadas.
 * O texto bruto nunca sai do aparelho: o JS interpreta e envia só o resultado.
 */
object Fila {
  private const val PREFS = "cnt_organiza_leitor"
  private const val CHAVE_FILA = "fila"
  private const val CHAVE_PACOTES = "pacotes"
  private const val MAXIMO = 200

  fun pacotes(ctx: Context): Set<String> =
    ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getStringSet(CHAVE_PACOTES, emptySet()) ?: emptySet()

  fun definirPacotes(ctx: Context, pacotes: List<String>) {
    ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putStringSet(CHAVE_PACOTES, pacotes.toSet()).apply()
  }

  @Synchronized
  fun adicionar(ctx: Context, item: JSONObject) {
    val prefs = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val atual = JSONArray(prefs.getString(CHAVE_FILA, "[]"))
    // Evita duplicata exata (o Android às vezes reposta a mesma notificação).
    for (i in 0 until atual.length()) {
      val o = atual.getJSONObject(i)
      if (o.optString("chave") == item.optString("chave") && o.optString("texto") == item.optString("texto")) return
    }
    atual.put(item)
    val corte = JSONArray()
    val inicio = maxOf(0, atual.length() - MAXIMO)
    for (i in inicio until atual.length()) corte.put(atual.get(i))
    prefs.edit().putString(CHAVE_FILA, corte.toString()).apply()
  }

  @Synchronized
  fun retirarTodas(ctx: Context): List<Map<String, Any>> {
    val prefs = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val atual = JSONArray(prefs.getString(CHAVE_FILA, "[]"))
    prefs.edit().putString(CHAVE_FILA, "[]").apply()
    val lista = mutableListOf<Map<String, Any>>()
    for (i in 0 until atual.length()) {
      val o = atual.getJSONObject(i)
      lista.add(
        mapOf(
          "pacote" to o.optString("pacote"),
          "titulo" to o.optString("titulo"),
          "texto" to o.optString("texto"),
          "quando" to o.optLong("quando"),
        ),
      )
    }
    return lista
  }
}
