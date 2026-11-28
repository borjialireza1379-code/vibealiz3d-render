import { Composition } from "remotion";
import { VZ02LOOK, VZ02LOOK_FPS, VZ02LOOK_FRAMES } from "./vz02/Video";

export const RemotionRoot: React.FC = () => (
  <Composition id="VZ02LOOK-Silent" component={VZ02LOOK} durationInFrames={VZ02LOOK_FRAMES} fps={VZ02LOOK_FPS} width={1920} height={1080} defaultProps={{ silent: true }} />
);
