// The app talks to this interface only. Phase 1 uses the on-phone adapter (localRepository).
// The PACKLESS backend adapter will implement the same interface once the handover is ready.
import type { EvidenceEdit, Journey, JourneyEvidence, Opportunity, SavedRoute, Stop, Vehicle } from '@/domain/types';

export interface Repository {
  // Vehicles
  listVehicles(): Promise<Vehicle[]>;
  saveVehicle(v: Vehicle): Promise<void>;
  activeVehicleId(): Promise<string | null>;
  setActiveVehicle(id: string): Promise<void>;

  // Journeys
  listJourneys(): Promise<Journey[]>;
  getJourney(id: string): Promise<Journey | null>;
  saveJourney(j: Journey): Promise<void>;
  deleteJourney(id: string): Promise<void>;

  // Evidence, with an audit trail for corrections after a journey has ended
  getEvidence(journeyId: string): Promise<JourneyEvidence | null>;
  saveEvidence(e: JourneyEvidence): Promise<void>;
  correctEvidence(e: JourneyEvidence, edits: Omit<EvidenceEdit, 'id' | 'at'>[]): Promise<void>;
  listEdits(journeyId: string): Promise<EvidenceEdit[]>;

  // Frequently driven routes
  listRoutes(): Promise<SavedRoute[]>;
  saveRoute(r: SavedRoute): Promise<void>;
  deleteRoute(id: string): Promise<void>;

  // Today's run
  listStops(day: string): Promise<Stop[]>;
  saveStop(s: Stop): Promise<void>;
  deleteStop(id: string): Promise<void>;

  // Settings
  getSetting(key: string): Promise<string | null>;
  setSetting(key: string, value: string): Promise<void>;

  /** Deletes everything stored on this phone. */
  wipe(): Promise<void>;
}

/** Collection opportunities. Phase 1 only has the demonstration source. */
export interface OpportunitySource {
  readonly isDemo: boolean;
  list(): Promise<Opportunity[]>;
}
