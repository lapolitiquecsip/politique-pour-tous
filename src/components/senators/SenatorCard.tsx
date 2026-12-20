"use client";

import { useState, memo, useMemo } from "react";
import Link from "next/link";
import { ChevronRight, Lock } from "lucide-react";
import { getFullPartyName } from "@/lib/party-utils";
import { groupeSenat, nomGroupeSenateur } from "@/lib/senate-groups";

export interface Senator {
  id: string;
  first_name: string;
  last_name: string;
  party: string | null;
  senate_group?: string | null;
  department: string;
  slug: string;
  photo_url: string;
}

const partyColors: Record<string, string> = {
  "Les Républicains": "bg-[#0055A4]",
  "Droite Républicaine": "bg-[#0055A4]",
  "Socialiste, Écologiste et Républicain": "bg-pink-500",
  "Union Centriste": "bg-orange-500",
  "Rassemblement des démocrates, progressistes et indépendants": "bg-amber-400",
  "Communiste Républicain Citoyen Écologiste - Kanaky": "bg-red-600",
  "Rassemblement National": "bg-[#0D2145]",
  "Écologiste - Solidarité et Territoires": "bg-emerald-600",
  "Les Indépendants - République et Territoires": "bg-cyan-600",
  "Rassemblement Démocratique et Social Européen": "bg-rose-700",
};

export const SenatorCard = memo(function SenatorCard({ 
  senator, 
  isBlurred = false 
}: { 
  senator: Senator; 
  isBlurred?: boolean;
}) {
  const expandedParty = getFullPartyName(senator.party || "");
  const colorClass = partyColors[expandedParty] || "bg-slate-500";
  const initials = `${senator.first_name.charAt(0)}${senator.last_name.charAt(0)}`;
  
  const [imgError, setImgError] = useState(false);

  return (
    <div 
      className={`bg-card border border-border shadow-sm rounded-2xl p-6 flex flex-col items-center transition-all text-center relative group ${
        isBlurred ? "pointer-events-none" : "hover:shadow-lg hover:border-slate-300 cursor-pointer"
      }`}
    >
      {/* Decorative Senate Band */}
      <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-red-600 via-white to-blue-600 opacity-50"></div>{" "}
      
      {!isBlurred ? (
        <Link href={`/senateurs/${senator.slug}`} className="w-full flex flex-col items-center">
            <SenatorContent senator={senator} isBlurred={isBlurred} imgError={imgError} setImgError={setImgError} initials={initials} colorClass={colorClass} />
        </Link>
      ) : (
        <SenatorContent senator={senator} isBlurred={isBlurred} imgError={imgError} setImgError={setImgError} initials={initials} colorClass={colorClass} />
      )}{" "}

      {isBlurred && (
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="bg-white/90 p-2 rounded-full shadow-lg border border-amber-200">
            <Lock className="w-5 h-5 text-amber-700 dark:text-amber-400" />
          </div>
        </div>
      )}{" "}

      {!isBlurred && (
        <div className="absolute top-4 right-4 text-muted-foreground opacity-0 group-hover:opacity-100 group-hover:text-amber-600 transition-all transform translate-x-2 group-hover:translate-x-0">
          <ChevronRight className="w-6 h-6" />
        </div>
      )}
    </div>
  );
});

function SenatorContent({ senator, isBlurred, imgError, setImgError, initials, colorClass }: any) {
  return (
    <div className={`${isBlurred ? "blur-[6px] select-none" : ""} w-full flex flex-col items-center`}>
      <div className="absolute -top-12 left-1/2 -translate-x-1/2">
        <div className="relative group/photo">
          {!imgError ? (
            <img
              src={senator.photo_url}
              alt={senator.last_name}
              className="w-24 h-24 rounded-full object-cover object-top border-[3px] border-border shadow-md transform group-hover/photo:scale-110 transition-transform duration-500"
              onError={() => setImgError(true)}
            />
          ) : (
            <div className="w-24 h-24 rounded-full bg-gradient-to-br from-slate-400 to-slate-600 border-[3px] border-border shadow-md flex items-center justify-center text-white text-2xl font-black">
              {initials}
            </div>
          )}
        </div>
      </div>{" "}
      
      <h3 className="text-xl font-bold text-foreground mb-2 group-hover:text-amber-700 transition-colors mt-12">
        {senator.first_name} {senator.last_name}
      </h3>{" "}
      
      <span className={`px-3 py-1 text-[10px] font-bold uppercase tracking-wider rounded-full text-white mb-3 ${colorClass} max-w-full truncate block`} style={senator.senate_group ? { backgroundColor: groupeSenat(senator.senate_group).color } : undefined}>
        {nomGroupeSenateur(senator.senate_group, senator.party)}
      </span>{" "}
      
      <p className="text-muted-foreground text-sm">
        Sénat • {senator.department}
      </p>
    </div>
  );
}

export default SenatorCard;
