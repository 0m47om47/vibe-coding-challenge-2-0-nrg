"use client";

import { useAuth } from "@/components/AuthProvider";
import { PlayerProfile, PlayerProfileEmpty } from "@/components/PlayerProfile";
import { TrialSquadCard } from "@/components/TrialSquadCard";

// A player sees only their own profile. The backend refuses anyone else's.
export default function MyProfilePage() {
  const { user } = useAuth();
  if (!user?.playerId) return <PlayerProfileEmpty />;
  return (
    <>
      <TrialSquadCard />
      <PlayerProfile playerId={user.playerId} />
    </>
  );
}
