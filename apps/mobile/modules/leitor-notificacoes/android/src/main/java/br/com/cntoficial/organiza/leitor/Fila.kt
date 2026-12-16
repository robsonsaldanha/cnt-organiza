package br.com.cntoficial.organiza.leitor

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID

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
    if (!item.has("id")) item.put("id", UUID.randomUUID().toString())
    atual.put(item)
    val corte = JSONArray()
    val inicio = maxOf(0, atual.length() - MAXIMO)
    for (i in inicio until atual.length()) corte.put(atual.get(i))
    prefs.edit().putString(CHAVE_FILA, corte.toString()).apply()
  }

  /** Lê a fila sem apagar: cada item só sai com [remover], depois de enviado. */
  @Synchronized
  fun ler(ctx: Context): List<Map<String, Any>> {
    val prefs = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val atual = JSONArray(prefs.getString(CHAVE_FILA, "[]"))
    val lista = mutableListOf<Map<String, Any>>()
    for (i in 0 until atual.length()) {
      val o = atual.getJSONObject(i)
      lista.add(
        mapOf(
          "id" to o.optString("id"),
          "pacote" to o.optString("pacote"),
          "titulo" to o.optString("titulo"),
          "texto" to o.optString("texto"),
          "quando" to o.optLong("quando"),
        ),
      )
    }
    return lista
  }

  /** Tira da fila os itens já tratados (enviados ou que não são de banco). */
  @Synchronized
  fun remover(ctx: Context, ids: List<String>) {
    if (ids.isEmpty()) return
    val prefs = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val atual = JSONArray(prefs.getString(CHAVE_FILA, "[]"))
    val alvo = ids.toSet()
    val resto = JSONArray()
    for (i in 0 until atual.length()) {
      val o = atual.getJSONObject(i)
      if (!alvo.contains(o.optString("id"))) resto.put(o)
    }
    prefs.edit().putString(CHAVE_FILA, resto.toString()).apply()
  }

  /** Esvazia a fila (ao sair da conta: nada de um usuário fica para o próximo). */
  @Synchronized
  fun limpar(ctx: Context) {
    ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(CHAVE_FILA, "[]").apply()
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
