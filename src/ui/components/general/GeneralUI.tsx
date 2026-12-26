import React from "react";
import NavigationBar, {
  type NavigationBarProps,
} from "./navigationBar/NavigationBar";

const GeneralUI: React.FC<NavigationBarProps> = (props) => {
  return <NavigationBar {...props} />;
};

export default GeneralUI;
