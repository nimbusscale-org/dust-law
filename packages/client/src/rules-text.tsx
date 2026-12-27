import { BOUNTIES } from "@dust-law/engine/src/bounty.js";
import type { ReactNode } from "react";
import { BountyDescription } from "./bounty-description.js";
import { DeadZonePicture, HostilePictures } from "./rules-pictures.js";

function RulesPart({
  name,
  heading,
  children,
}: {
  readonly name: string;
  readonly heading: string;
  readonly children: ReactNode;
}): ReactNode {
  return (
    <section data-rules-part={name}>
      <h3>{heading}</h3>
      {children}
    </section>
  );
}

// Repeats FR-17, FR-23, FR-28, FR-29, FR-91 and FR-124-1.
function Goal(): ReactNode {
  return (
    <RulesPart name="goal" heading="The goal">
      <p>
        Together, the players lay square tiles to build one map of the wastes.
        Whoever has the most points at the end wins. If players tie for the
        most, they all win.
      </p>
      <p>You get most of your points from features. There are four kinds:</p>
      <ul>
        <li>
          <strong>Bastion:</strong> a walled settlement.
        </li>
        <li>
          <strong>Road:</strong> a route that runs from tile to tile.
        </li>
        <li>
          <strong>Outpost:</strong> a lone station that fills its tile.
        </li>
        <li>
          <strong>Wasteland:</strong> the open ground between the others.
        </li>
      </ul>
      <p>
        Bastions, roads and wastelands can grow. When two tiles touch, the parts
        that meet join into one bigger feature.
      </p>
      <p>
        You start with 2 tiles in your hand and 7 enforcers. Enforcers are your
        pieces. You put them on features to get points.
      </p>
    </RulesPart>
  );
}

// Repeats FR-40, FR-45, FR-47, FR-49, FR-50, FR-52, FR-59, FR-70, FR-75, FR-79, FR-81, FR-82,
// FR-120, FR-121 and FR-121-1.
function Turn(): ReactNode {
  return (
    <RulesPart name="turn" heading="Your turn">
      <ol>
        <li>
          <strong>Lay:</strong> lay one tile from your hand. You can rotate it
          first.
        </li>
        <li>
          <strong>Deploy:</strong> put one enforcer on the tile you just laid,
          or skip this.
        </li>
        <li>
          <strong>Garrisons:</strong> if your tile finished a bastion or an
          outpost, players can leave an enforcer there for the rest of the game.
          That enforcer is called a garrison.
        </li>
        <li>
          <strong>Scoring:</strong> each bastion, road and outpost that your
          tile finished is scored.
        </li>
        <li>
          <strong>Bounties:</strong> players who have met the goal of a bounty
          get its points.
        </li>
        <li>
          <strong>Draw:</strong> you draw a new tile, if there are any left to
          draw.
        </li>
      </ol>
      <p>
        Your turn then ends by itself. You can&apos;t take back a choice once
        you&apos;ve made it.
      </p>
      <p>
        If none of your tiles fits anywhere, you do none of these steps. You
        discard one tile, draw another if there are any left, and your turn
        ends.
      </p>
    </RulesPart>
  );
}

// Meets FR-133-2 and FR-133-3. Repeats FR-41, FR-42, FR-43, FR-44, FR-123-1 and FR-123-2.
function Laying(): ReactNode {
  return (
    <RulesPart name="laying" heading="Where you can lay a tile">
      <p>
        Lay your tile in an empty space that shares an edge with a tile on the
        board. Touching at a corner isn&apos;t enough. The board has no limits,
        so it can grow in any direction.
      </p>
      <p>Each edge of your tile has to match the edge it touches:</p>
      <ul>
        <li>A bastion can touch only a bastion.</li>
        <li>A road can touch a road or an outpost.</li>
        <li>A wasteland can touch a wasteland or an outpost.</li>
        <li>An outpost can touch a road or a wasteland.</li>
      </ul>
      <p>
        Two outposts can never be next to each other, not even corner to corner.
      </p>
      <DeadZonePicture />
    </RulesPart>
  );
}

// Repeats FR-52, FR-53, FR-54, FR-55, FR-69, FR-75 and FR-110-1.
function Enforcers(): ReactNode {
  return (
    <RulesPart name="enforcers" heading="Deploying enforcers">
      <p>
        To deploy is to put one of your enforcers on a feature of the tile you
        just laid. An enforcer&apos;s role depends on the feature it&apos;s on:
      </p>
      <ul>
        <li>A judge is in a bastion.</li>
        <li>A rider is on a road.</li>
        <li>A warden is on an outpost.</li>
        <li>A ranger is in a wasteland.</li>
      </ul>
      <p>
        You can deploy only on a feature that has no enforcer on it, yours or
        anyone else&apos;s. Look at the whole feature, on every tile it covers.
        But a tile can later join two features that both have enforcers, and
        then they all stay.
      </p>
      <p>
        You can&apos;t pick up an enforcer you&apos;ve deployed. It comes back
        to you once its feature is scored, unless it&apos;s a garrison. You skip
        this step when you have no enforcers left, or nowhere to put one.
      </p>
    </RulesPart>
  );
}

// Repeats FR-56, FR-57, FR-58, FR-60, FR-61, FR-62, FR-63 and FR-90.
function Features(): ReactNode {
  return (
    <RulesPart name="features" heading="Finishing features">
      <ul>
        <li>
          <strong>Bastion:</strong> finished when none of its edges is next to
          an empty space. It&apos;s worth 2 points for each of its tiles.
        </li>
        <li>
          <strong>Road:</strong> finished when none of its edges is next to an
          empty space. It&apos;s worth 1 point for each of its tiles. An outpost
          that it ends at isn&apos;t one of its tiles.
        </li>
        <li>
          <strong>Outpost:</strong> finished when there are tiles in all 8
          spaces around it. Those 8 tiles and its own are worth 1 point each,
          except any with a bastion on them.
        </li>
        <li>
          <strong>Wasteland:</strong> never finished. It&apos;s scored only when
          the game ends. It&apos;s worth 3 points for each finished bastion that
          it borders, which means they touch on the same tile.
        </li>
      </ul>
      <p>
        A tile counts once for a bastion or a road, even when two parts of it
        are on that tile. A finished bastion counts for every wasteland that
        borders it, whoever got the bastion&apos;s points.
      </p>
    </RulesPart>
  );
}

// Meets FR-133-1. Repeats FR-22, FR-31, FR-64, FR-121-7, FR-121-8 and FR-121-9.
function Control(): ReactNode {
  return (
    <RulesPart name="control" heading="Control and hostiles">
      <p>
        Control decides who gets the points when a feature is scored. You need
        at least one enforcer on the feature to get any.
      </p>
      <p>
        Some tiles carry a hostile, which works against every player on its
        feature. There are three kinds:
      </p>
      <HostilePictures />
      <ol>
        <li>
          Count your enforcers and the hostiles on the feature. If there are
          more hostiles, you&apos;re out and get nothing for it.
        </li>
        <li>
          Of the players still in, the one with the most enforcers gets the
          points. Players who tie for the most share them equally.
        </li>
        <li>
          If there are as many hostiles as you have enforcers, the hostiles
          count as one more player in the tie. Their share is lost.
        </li>
      </ol>
      <p>
        Shares are rounded down. For example, a bastion worth 10 points has one
        judge of yours, one judge of another player and one gang stronghold. The
        points are split three ways, so you each get 3.
      </p>
    </RulesPart>
  );
}

// Repeats FR-70, FR-71, FR-75, FR-121-1, FR-121-3, FR-121-4, FR-121-5 and FR-121-6.
function Garrisons(): ReactNode {
  return (
    <RulesPart name="garrisons" heading="Garrisons">
      <p>
        When a bastion is finished, each player with a judge in it can leave one
        there as a garrison, even if they won&apos;t get the bastion&apos;s
        points. When an outpost is finished, the player with a warden on it can
        leave that warden. Players choose one at a time, starting with the
        player whose turn it is.
      </p>
      <p>
        A garrison still counts as your enforcer when its bastion or outpost is
        scored. It then stays for the rest of the game, so you don&apos;t get it
        back. It helps you in two ways:
      </p>
      <ul>
        <li>
          <strong>Garrison bonus:</strong> you get 2 points when a road that
          ends at its bastion or outpost is scored, whoever controls the road.
          When you leave the garrison, you also get 2 points for each such road
          that was scored on an earlier turn.
        </li>
        <li>
          <strong>Fewer hostiles:</strong> it cancels one hostile on each road
          that ends at its bastion or outpost, and in each wasteland that
          borders it. This works only for you, and only where you have an
          enforcer. A wasteland borders an outpost when it touches an edge of
          the outpost&apos;s tile.
        </li>
      </ul>
    </RulesPart>
  );
}

// Meets FR-122-5. Repeats FR-19, FR-79, FR-80, FR-81, FR-82, FR-83, FR-84, FR-85 and FR-86.
function Bounties(): ReactNode {
  return (
    <RulesPart name="bounties" heading="Bounties">
      <p>
        A bounty is a goal that any player can race to meet. Each game has 3 of
        these, picked at random. The first player to meet one gets its points,
        and then it&apos;s gone. Players who meet it on the same turn split the
        points equally, rounded down.
      </p>
      <ul className="bounties">
        {BOUNTIES.map(({ name, points }) => (
          <li key={name} data-rules-bounty={name}>
            <BountyDescription name={name} points={points} />
          </li>
        ))}
      </ul>
      <p>
        Only what you did yourself counts. To get points from a feature, you
        need at least 1 point for the feature itself, so a garrison bonus
        isn&apos;t enough. A raider camp that a garrison cancelled still counts
        for Clear the Road.
      </p>
    </RulesPart>
  );
}

// Repeats FR-87, FR-88, FR-89 and FR-91.
function End(): ReactNode {
  return (
    <RulesPart name="end" heading="How the game ends">
      <p>
        The game ends when no player has a tile left. Enforcers on unfinished
        bastions, roads and outposts then go back to their players, with no
        points.
      </p>
      <p>
        Last, each wasteland with a ranger in it is scored. The player with the
        most points wins, and players who tie for the most all win.
      </p>
    </RulesPart>
  );
}

// Meets FR-122-2. The comment on each part lists the requirements that its text repeats in simpler
// words, so a search for a changed requirement's ID finds the text to change with it.
export function RulesText(): ReactNode {
  return (
    <div className="rules-parts">
      <Goal />
      <Turn />
      <Laying />
      <Enforcers />
      <Features />
      <Control />
      <Garrisons />
      <Bounties />
      <End />
    </div>
  );
}
