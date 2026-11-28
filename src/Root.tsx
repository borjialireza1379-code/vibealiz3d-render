import { Composition } from "remotion";
import { VZ02, VZ02_FPS, VZ02_FRAMES } from "./vz02/Video";

export const RemotionRoot: React.FC = () => (
  <Composition id="VZ02-Silent" component={VZ02} durationInFrames={VZ02_FRAMES} fps={VZ02_FPS} width={1920} height={1080} defaultProps={{ silent: true }} />
);
