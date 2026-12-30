package com.roadpulse.app.ui.screens.parent

import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.roadpulse.app.data.auth.AuthManager
import com.roadpulse.app.data.auth.CloudHttpException
import com.roadpulse.app.ui.theme.CarbonDark
import com.roadpulse.app.ui.theme.CardBorder
import com.roadpulse.app.ui.theme.HyperCyan
import com.roadpulse.app.ui.theme.MidnightCard
import com.roadpulse.app.ui.theme.OptimalGreen
import com.roadpulse.app.ui.theme.RacingRed
import com.roadpulse.app.ui.theme.SportAmber
import com.roadpulse.app.ui.theme.TextMuted
import com.roadpulse.app.ui.theme.TextPrimary
import com.roadpulse.app.ui.theme.TextSecondary
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import org.json.JSONObject
import java.util.Locale

@Composable
fun ParentPanelScreen(onLogout: () -> Unit, modifier: Modifier = Modifier) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var dashboard by remember { mutableStateOf<JSONObject?>(null) }
    var pairingEmail by remember { mutableStateOf("") }
    var updating by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var loadError by remember { mutableStateOf<String?>(null) }

    suspend fun refresh() {
        AuthManager.cloudRequest("/api/parent/rider-status")
            .onSuccess {
                dashboard = it
                loadError = null
            }.onFailure {
                dashboard = null
                loadError = it.message
                if ((it as? CloudHttpException)?.status == 401) onLogout()
            }
    }

    LaunchedEffect(Unit) {
        while (true) {
            refresh()
            delay(5000)
        }
    }

    val state = dashboard
    val rider = state?.optJSONObject("rider")
    val authorized = state?.optBoolean("authorized") == true
    val cardShape = RoundedCornerShape(16.dp)

    Box(
        modifier = modifier
            .fillMaxSize()
            .background(CarbonDark)
            .imePadding(),
        contentAlignment = Alignment.TopCenter
    ) {
        Column(
            modifier = Modifier
                .widthIn(max = 660.dp)
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .padding(20.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            // Header
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(
                        text = "GUARDIAN",
                        color = HyperCyan,
                        fontSize = 10.sp,
                        fontWeight = FontWeight.Bold,
                        fontFamily = FontFamily.Monospace,
                        letterSpacing = 1.4.sp
                    )
                    Text(
                        text = "Guardian dashboard",
                        color = TextPrimary,
                        style = MaterialTheme.typography.headlineSmall
                    )
                }
                OutlinedButton(
                    onClick = onLogout,
                    shape = RoundedCornerShape(10.dp),
                    border = androidx.compose.foundation.BorderStroke(1.dp, RacingRed.copy(alpha = 0.45f)),
                    colors = ButtonDefaults.outlinedButtonColors(contentColor = RacingRed)
                ) {
                    Text("Sign out", fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                }
            }

            if (state == null) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(cardShape)
                        .background(MidnightCard)
                        .border(1.dp, CardBorder, cardShape)
                        .padding(24.dp),
                    contentAlignment = Alignment.Center
                ) {
                    if (loadError == null) {
                        CircularProgressIndicator(color = HyperCyan, strokeWidth = 2.5.dp)
                    } else {
                        Text(loadError.orEmpty(), color = RacingRed, fontSize = 14.sp)
                    }
                }
            }

            if (state != null) {
                val statusKey = state.optString("status")
                val statusAccent = when (statusKey) {
                    "approved" -> OptimalGreen
                    "pending_approval" -> SportAmber
                    "rejected", "revoked" -> RacingRed
                    else -> TextMuted
                }
                val statusLabel = when (statusKey) {
                    "approved" -> "Access approved"
                    "pending_approval" -> "Waiting for rider approval"
                    "rejected" -> "The rider declined the request"
                    "revoked" -> "The rider removed access"
                    else -> "Enter your rider’s registered email below"
                }

                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(cardShape)
                        .background(MidnightCard)
                        .border(1.dp, CardBorder, cardShape)
                        .padding(18.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = rider?.optString("name")?.ifBlank { null }
                                ?: rider?.optString("email")?.ifBlank { null }
                                ?: "Connect a rider",
                            color = TextPrimary,
                            style = MaterialTheme.typography.titleLarge,
                            modifier = Modifier.weight(1f)
                        )
                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(999.dp))
                                .background(statusAccent.copy(alpha = 0.14f))
                                .border(1.dp, statusAccent.copy(alpha = 0.4f), RoundedCornerShape(999.dp))
                                .padding(horizontal = 10.dp, vertical = 4.dp)
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                Box(
                                    modifier = Modifier
                                        .size(6.dp)
                                        .background(statusAccent, CircleShape)
                                )
                                Text(
                                    text = statusKey.replace('_', ' ').uppercase(Locale.ROOT).ifBlank { "UNLINKED" },
                                    color = statusAccent,
                                    fontSize = 10.sp,
                                    fontWeight = FontWeight.Bold,
                                    fontFamily = FontFamily.Monospace
                                )
                            }
                        }
                    }
                    Text(statusLabel, color = TextSecondary, fontSize = 13.5.sp)
                    if (authorized) {
                        rider?.optString("bikeModel")?.takeIf { it.isNotBlank() }?.let {
                            Text(
                                text = it,
                                color = HyperCyan,
                                fontSize = 12.sp,
                                fontWeight = FontWeight.SemiBold,
                                fontFamily = FontFamily.Monospace
                            )
                        }
                    }
                }
            }

            if (authorized && state != null) {
                val beacon = state.optJSONObject("beacon")
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(cardShape)
                        .background(MidnightCard)
                        .border(1.dp, CardBorder, cardShape)
                        .padding(18.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Text(
                        text = "LIVE RIDE",
                        color = HyperCyan,
                        fontSize = 10.sp,
                        fontWeight = FontWeight.Bold,
                        fontFamily = FontFamily.Monospace,
                        letterSpacing = 1.2.sp
                    )
                    if (beacon == null) {
                        Text("There is no current ride update.", color = TextSecondary, fontSize = 14.sp)
                    } else {
                        Row(
                            verticalAlignment = Alignment.Bottom,
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            Text(
                                text = "${beacon.optDouble("currentSpeedKmh", 0.0).toInt()}",
                                color = TextPrimary,
                                fontSize = 36.sp,
                                fontWeight = FontWeight.Bold,
                                fontFamily = FontFamily.Monospace
                            )
                            Text(
                                text = "km/h",
                                color = HyperCyan,
                                fontSize = 14.sp,
                                fontWeight = FontWeight.SemiBold,
                                modifier = Modifier.padding(bottom = 6.dp)
                            )
                        }
                        val latitude = beacon.optDouble("latitude")
                        val longitude = beacon.optDouble("longitude")
                        if (latitude.isFinite() && longitude.isFinite()) {
                            OutlinedButton(
                                onClick = {
                                    val uri = Uri.parse("geo:$latitude,$longitude?q=$latitude,$longitude")
                                    try {
                                        context.startActivity(Intent(Intent.ACTION_VIEW, uri))
                                    } catch (_: ActivityNotFoundException) {
                                        error = "Install a maps app to open this location."
                                    }
                                },
                                shape = RoundedCornerShape(10.dp),
                                border = androidx.compose.foundation.BorderStroke(1.dp, HyperCyan.copy(alpha = 0.45f)),
                                colors = ButtonDefaults.outlinedButtonColors(contentColor = HyperCyan)
                            ) {
                                Text("Open location", fontWeight = FontWeight.SemiBold)
                            }
                        }
                    }
                }

                state.optJSONArray("trips")?.takeIf { it.length() > 0 }?.let { trips ->
                    Text(
                        text = "RECENT RIDES",
                        color = TextMuted,
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold,
                        fontFamily = FontFamily.Monospace,
                        letterSpacing = 1.2.sp
                    )
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        repeat(trips.length()) { index ->
                            val trip = trips.optJSONObject(index)
                            if (trip != null) {
                                val distance = trip.optDouble("distance", trip.optDouble("totalDistanceMeters", 0.0) / 1000.0)
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clip(RoundedCornerShape(12.dp))
                                        .background(MidnightCard)
                                        .border(1.dp, CardBorder, RoundedCornerShape(12.dp))
                                        .padding(14.dp),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Text(
                                        text = trip.optString("title", "Ride"),
                                        color = TextPrimary,
                                        fontWeight = FontWeight.SemiBold,
                                        modifier = Modifier.weight(1f)
                                    )
                                    Text(
                                        text = String.format(Locale.getDefault(), "%.1f km", distance),
                                        color = HyperCyan,
                                        fontFamily = FontFamily.Monospace,
                                        fontWeight = FontWeight.Bold
                                    )
                                }
                            }
                        }
                    }
                }

                state.optJSONArray("notifications")?.takeIf { it.length() > 0 }?.let { alerts ->
                    Text(
                        text = "SAFETY ALERTS",
                        color = SportAmber,
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold,
                        fontFamily = FontFamily.Monospace,
                        letterSpacing = 1.2.sp
                    )
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        repeat(alerts.length()) { index ->
                            val alert = alerts.optJSONObject(index)
                            if (alert != null) {
                                Column(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clip(RoundedCornerShape(12.dp))
                                        .background(MidnightCard)
                                        .border(1.dp, SportAmber.copy(alpha = 0.35f), RoundedCornerShape(12.dp))
                                        .padding(14.dp),
                                    verticalArrangement = Arrangement.spacedBy(4.dp)
                                ) {
                                    Text(
                                        text = alert.optString("title"),
                                        color = TextPrimary,
                                        style = MaterialTheme.typography.titleSmall
                                    )
                                    Text(
                                        text = alert.optString("message"),
                                        color = TextSecondary,
                                        fontSize = 13.sp
                                    )
                                }
                            }
                        }
                    }
                }
            }

            // Connect / Request Access Card
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(cardShape)
                    .background(MidnightCard)
                    .border(1.dp, CardBorder, cardShape)
                    .padding(18.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Text(
                    text = "LINK RIDER",
                    color = TextMuted,
                    fontSize = 10.sp,
                    fontWeight = FontWeight.Bold,
                    fontFamily = FontFamily.Monospace,
                    letterSpacing = 1.2.sp
                )
                OutlinedTextField(
                    value = pairingEmail,
                    onValueChange = { pairingEmail = it.take(254) },
                    modifier = Modifier.fillMaxWidth(),
                    label = { Text("Rider email") },
                    singleLine = true,
                    enabled = !updating,
                    shape = RoundedCornerShape(10.dp),
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email)
                )
                Button(
                    onClick = {
                        updating = true
                        error = null
                        scope.launch {
                            AuthManager.cloudRequest(
                                "/api/parent/connect-rider", "POST",
                                JSONObject().put("riderCodeOrEmail", pairingEmail.trim())
                            ).onSuccess {
                                pairingEmail = ""
                                refresh()
                            }.onFailure { error = it.message }
                            updating = false
                        }
                    },
                    enabled = !updating && pairingEmail.isNotBlank(),
                    shape = RoundedCornerShape(10.dp),
                    modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
                    colors = ButtonDefaults.buttonColors(
                        containerColor = HyperCyan,
                        contentColor = Color(0xFF041418)
                    )
                ) {
                    Text(
                        text = if (updating) "Sending request…" else "Request access",
                        fontWeight = FontWeight.Bold
                    )
                }
                error?.let {
                    Text(it, color = RacingRed, fontSize = 13.sp)
                }
            }
        }
    }
}
