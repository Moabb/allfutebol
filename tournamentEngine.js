// tournamentEngine.js - Motor de Formatos, Sorteios e Chaveamentos (Fase 2)

export function shuffleArray(items) {
    const arr = [...items];
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
}

export function buildGroups(teams, groupCount = 4, randomize = true) {
    const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
    const safeCount = Math.max(1, Math.min(groupCount, teams.length || 1));
    const pool = randomize ? shuffleArray(teams) : [...teams];

    const groups = {};
    for (let g = 0; g < safeCount; g++) {
        groups[letters[g]] = [];
    }

    pool.forEach((team, index) => {
        const gKey = letters[index % safeCount];
        groups[gKey].push({ ...team, group: gKey });
    });

    return groups;
}

export function generateRoundRobinMatches(teams, doubleRound = true) {
    const list = [...teams];
    if (list.length < 2) return [];

    const hasBye = list.length % 2 !== 0;
    if (hasBye) {
        list.push({ id: "BYE", name: "FOLGA", isBye: true });
    }

    const totalTeams = list.length;
    const roundsCount = totalTeams - 1;
    const matchesPerRound = totalTeams / 2;
    const fixtures = [];
    const rotating = [...list];

    for (let r = 0; r < roundsCount; r++) {
        const roundName = `Rodada ${r + 1}`;

        for (let m = 0; m < matchesPerRound; m++) {
            const t1 = rotating[m];
            const t2 = rotating[totalTeams - 1 - m];

            if (!t1.isBye && !t2.isBye) {
                const swapHomeAway = r % 2 === 1 && m === 0;
                const home = swapHomeAway ? t2 : t1;
                const away = swapHomeAway ? t1 : t2;

                fixtures.push({
                    id: `rr_r${r + 1}_m${m + 1}`,
                    round: roundName,
                    leg: 1,
                    homeTeamId: home.id,
                    awayTeamId: away.id,
                    homeName: home.name,
                    awayName: away.name,
                    homeLogo: home.logoUrl || "",
                    awayLogo: away.logoUrl || "",
                    status: "scheduled",
                    liveMatchId: null
                });
            }
        }

        const fixed = rotating[0];
        const rest = rotating.slice(1);
        rest.unshift(rest.pop());
        rotating.splice(0, rotating.length, fixed, ...rest);
    }

    if (doubleRound) {
        const firstLegCount = fixtures.length;
        for (let i = 0; i < firstLegCount; i++) {
            const base = fixtures[i];
            const roundNum = parseInt(base.round.replace(/\D+/g, ""), 10) || 1;
            fixtures.push({
                id: `${base.id}_volta`,
                round: `Rodada ${roundNum + roundsCount}`,
                leg: 2,
                homeTeamId: base.awayTeamId,
                awayTeamId: base.homeTeamId,
                homeName: base.awayName,
                awayName: base.homeName,
                homeLogo: base.awayLogo || "",
                awayLogo: base.homeLogo || "",
                status: "scheduled",
                liveMatchId: null
            });
        }
    }

    return fixtures;
}

export function generateKnockoutBracket(teams, mode = "sorteio_livre", doubleLeg = false) {
    if (teams.length < 2) return [];

    let pairs = [];

    if (mode === "potes_direcionado") {
        const pot1 = shuffleArray(teams.filter(t => Number(t.pot) === 1));
        const pot2 = shuffleArray(teams.filter(t => Number(t.pot) === 2));
        const others = shuffleArray(teams.filter(t => Number(t.pot) !== 1 && Number(t.pot) !== 2));

        const maxPairs = Math.max(pot1.length, pot2.length);
        for (let i = 0; i < maxPairs; i++) {
            const a = pot1[i] || others.shift();
            const b = pot2[i] || others.shift();
            if (a && b) pairs.push([a, b]);
        }
        while (others.length >= 2) {
            pairs.push([others.shift(), others.shift()]);
        }
    } else if (mode === "espelhado") {
        const half = Math.ceil(teams.length / 2);
        const sideA = teams.slice(0, half);
        const sideB = teams.slice(half);
        const combined = [...sideA, ...sideB];
        for (let i = 0; i + 1 < combined.length; i += 2) {
            pairs.push([combined[i], combined[i + 1]]);
        }
    } else {
        const shuffled = shuffleArray(teams);
        for (let i = 0; i + 1 < shuffled.length; i += 2) {
            pairs.push([shuffled[i], shuffled[i + 1]]);
        }
    }

    const stageLabel = getStageNameByMatchCount(pairs.length);
    const bracketMatches = [];

    pairs.forEach(([home, away], idx) => {
        const matchId = `ko_${stageLabel.toLowerCase().replace(/\s+/g, "_")}_${idx + 1}`;
        bracketMatches.push({
            id: matchId,
            stage: stageLabel,
            round: stageLabel,
            side: idx < pairs.length / 2 ? "A" : "B",
            leg: 1,
            homeTeamId: home.id,
            awayTeamId: away.id,
            homeName: home.name,
            awayName: away.name,
            homeLogo: home.logoUrl || "",
            awayLogo: away.logoUrl || "",
            winnerTeamId: null,
            nextMatchId: null,
            status: "scheduled",
            liveMatchId: null
        });

        if (doubleLeg) {
            bracketMatches.push({
                id: `${matchId}_volta`,
                stage: stageLabel,
                round: `${stageLabel} (Volta)`,
                side: idx < pairs.length / 2 ? "A" : "B",
                leg: 2,
                homeTeamId: away.id,
                awayTeamId: home.id,
                homeName: away.name,
                awayName: home.name,
                homeLogo: away.logoUrl || "",
                awayLogo: home.logoUrl || "",
                winnerTeamId: null,
                nextMatchId: null,
                status: "scheduled",
                liveMatchId: null
            });
        }
    });

    return bracketMatches;
}

export function generateOlympicCrossover(standingsByGroup, doubleLeg = false) {
    const groupKeys = Object.keys(standingsByGroup).sort();
    const pairs = [];

    for (let i = 0; i < groupKeys.length; i += 2) {
        const g1 = groupKeys[i];
        const g2 = groupKeys[i + 1];
        if (!g1 || !g2) continue;

        const firstG1 = standingsByGroup[g1]?.[0];
        const secondG2 = standingsByGroup[g2]?.[1];
        const firstG2 = standingsByGroup[g2]?.[0];
        const secondG1 = standingsByGroup[g1]?.[1];

        if (firstG1 && secondG2) pairs.push([firstG1, secondG2, `${g1}x${g2}`]);
        if (firstG2 && secondG1) pairs.push([firstG2, secondG1, `${g2}x${g1}`]);
    }

    const stageLabel = getStageNameByMatchCount(pairs.length);
    const result = [];

    pairs.forEach(([home, away, tag], idx) => {
        const baseId = `ko_${tag.toLowerCase()}_${idx + 1}`;
        result.push({
            id: baseId,
            stage: stageLabel,
            round: `${stageLabel} (${tag})`,
            leg: 1,
            homeTeamId: home.id,
            awayTeamId: away.id,
            homeName: home.name,
            awayName: away.name,
            homeLogo: home.logoUrl || "",
            awayLogo: away.logoUrl || "",
            winnerTeamId: null,
            nextMatchId: null,
            status: "scheduled",
            liveMatchId: null
        });

        if (doubleLeg) {
            result.push({
                id: `${baseId}_volta`,
                stage: stageLabel,
                round: `${stageLabel} (${tag} - Volta)`,
                leg: 2,
                homeTeamId: away.id,
                awayTeamId: home.id,
                homeName: away.name,
                awayName: home.name,
                homeLogo: away.logoUrl || "",
                awayLogo: home.logoUrl || "",
                winnerTeamId: null,
                nextMatchId: null,
                status: "scheduled",
                liveMatchId: null
            });
        }
    });

    return result;
}

export function getStageNameByMatchCount(matchCount) {
    if (matchCount <= 1) return "Final";
    if (matchCount === 2) return "Semifinal";
    if (matchCount === 4) return "Quartas de Final";
    if (matchCount === 8) return "Oitavas de Final";
    if (matchCount === 16) return "16-avos de Final";
    return "Fase Eliminatória";
}

export function buildLiveMatchPayload(fixture, homeTeam, awayTeam, designConfig, tournamentMeta = {}) {
    return {
        meta: {
            tournamentId: tournamentMeta.tournamentId || null,
            tournamentName: tournamentMeta.tournamentName || "",
            round: fixture.round || fixture.stage || "",
            fixtureId: fixture.id || null
        },
        config: {
            home: {
                name: homeTeam?.name || fixture.homeName || "CASA",
                shortName: homeTeam?.shortName || (fixture.homeName || "CAS").slice(0, 3).toUpperCase(),
                color1: homeTeam?.color1 || "#3b82f6",
                color2: homeTeam?.color2 || "#ffffff",
                logoUrl: homeTeam?.logoUrl || fixture.homeLogo || "",
                tactic: homeTeam?.tactic || "4-4-2",
                coach: homeTeam?.coach || "",
                players: homeTeam?.players || ""
            },
            away: {
                name: awayTeam?.name || fixture.awayName || "VISITANTE",
                shortName: awayTeam?.shortName || (fixture.awayName || "VIS").slice(0, 3).toUpperCase(),
                color1: awayTeam?.color1 || "#ef4444",
                color2: awayTeam?.color2 || "#ffffff",
                logoUrl: awayTeam?.logoUrl || fixture.awayLogo || "",
                tactic: awayTeam?.tactic || "4-4-2",
                coach: awayTeam?.coach || "",
                players: awayTeam?.players || ""
            },
            design: designConfig || {
                style: "cyber",
                primary: "#1e1b4b",
                secondary: "#0f172a",
                accent: "#f59e0b"
            }
        },
        stats: {
            home: { goals: 0, shotsOn: 0, shotsOff: 0, fouls: 0, corners: 0, yellowCards: 0, redCards: 0 },
            away: { goals: 0, shotsOn: 0, shotsOff: 0, fouls: 0, corners: 0, yellowCards: 0, redCards: 0 }
        },
        timer: {
            seconds: 0,
            isRunning: false,
            period: "1° TEMPO",
            injuryTime: 0,
            showInjury: true
        },
        penalties: {
            home: ["0", "0", "0", "0", "0"],
            away: ["0", "0", "0", "0", "0"],
            currentShot: 0,
            currentTeam: "home"
        },
        overlays: {
            placar: true,
            stats: false,
            lineupHome: false,
            lineupAway: false,
            substitution: false,
            penalties: false,
            endgame: false
        }
    };
}