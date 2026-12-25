import { facilitiesKey, facilityKey, invitationsKey } from "@/api/queries";
import { useQueryClient } from "@tanstack/react-query";

/**
 * Loads a facility's members and invitations again, and the user's own role. For after a command
 * failed, which can mean that someone else has changed any of them.
 */
export function useRefreshFacility(facilityId: string) {
  const queryClient = useQueryClient();
  return () => {
    for (const queryKey of [facilitiesKey, facilityKey(facilityId), invitationsKey(facilityId)]) {
      void queryClient.invalidateQueries({ queryKey });
    }
  };
}
