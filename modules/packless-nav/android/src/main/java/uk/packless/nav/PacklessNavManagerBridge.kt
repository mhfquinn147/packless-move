package uk.packless.nav

import android.content.Context
import android.util.Log
import androidx.car.app.navigation.NavigationManager
import androidx.car.app.navigation.NavigationManagerCallback
import com.stadiamaps.ferrostar.car.app.navigation.TurnByTurnNotificationManager
import com.stadiamaps.ferrostar.car.app.template.models.FerrostarTrip
import com.stadiamaps.ferrostar.core.NavigationViewModel
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.launchIn
import kotlinx.coroutines.flow.mapNotNull
import kotlinx.coroutines.flow.onEach
import uniffi.ferrostar.DrivingSide

/**
 * Tells Android Auto about the trip (so the car's own cluster and notifications show turns).
 * Same as WhichDoor's: a step the Car App Library can't describe is skipped instead of crashing.
 */
class PacklessNavManagerBridge(
  private val navigationManager: NavigationManager,
  private val context: Context,
  private val notificationManager: TurnByTurnNotificationManager?,
  private val viewModel: NavigationViewModel,
  private val onStopNavigation: () -> Unit,
  private val isCarForeground: () -> Boolean,
) {
  private var tripJob: Job? = null
  private var notificationJob: Job? = null
  private var wasNavigating = false

  fun start(scope: CoroutineScope) {
    navigationManager.setNavigationManagerCallback(object : NavigationManagerCallback {
      override fun onStopNavigation() { this@PacklessNavManagerBridge.onStopNavigation() }
    })
    tripJob = viewModel.navigationUiState.onEach { state ->
      val navigating = state.isNavigating()
      if (navigating && !wasNavigating) {
        try { navigationManager.navigationStarted(); wasNavigating = true } catch (e: Exception) { Log.w(TAG, "navigationStarted", e) }
      }
      if (navigating) {
        state.tripState?.let { ts ->
          try {
            val trip = FerrostarTrip.Builder(context)
              .setTripState(ts)
              .setBackupDrivingSide(DrivingSide.LEFT)
              .apply { state.destination?.let { setDestination(it) } }
              .build()
            navigationManager.updateTrip(trip)
          } catch (e: Exception) { Log.w(TAG, "Trip summary skipped", e) }
        }
      }
      if (!navigating && wasNavigating) {
        try { notificationManager?.clear(); navigationManager.navigationEnded() } catch (e: Exception) { Log.w(TAG, "navigationEnded", e) }
        wasNavigating = false
      }
    }.launchIn(scope)
    notificationJob = viewModel.navigationUiState
      .mapNotNull { it.spokenInstruction }
      .distinctUntilChanged { a, b -> a.text == b.text }
      .onEach { i -> if (!isCarForeground()) try { notificationManager?.update(i) } catch (e: Exception) { Log.w(TAG, "Notification skipped", e) } }
      .launchIn(scope)
  }

  fun stop() {
    tripJob?.cancel(); tripJob = null
    notificationJob?.cancel(); notificationJob = null
    try { notificationManager?.clear() } catch (_: Exception) {}
    if (wasNavigating) {
      try { navigationManager.navigationEnded() } catch (_: Exception) {}
      wasNavigating = false
    }
    try { navigationManager.clearNavigationManagerCallback() } catch (_: Exception) {}
  }

  private companion object { const val TAG = "PacklessCarBridge" }
}
