/*
[INPUT]  ：children (Page Content)
[OUTPUT] ：Animated Container
[POS]    ：Layout Component
[DECISION]：Encapsulate motion logic to keep App.jsx clean.
*/
import React from "react";
import { motion } from "framer-motion";
import { PAGE_VARIANTS } from "../styles/motion";

const AnimateLayout = ({ children, className }) => {
  return (
    <motion.div
      variants={PAGE_VARIANTS}
      initial="initial"
      animate="animate"
      exit="exit"
      className={`scroll-container ${className || ""}`}
      style={{
        position: "absolute",
        // Start the scroll viewport just below the 40px window drag region,
        // so scrolled content never slides underneath it (clicks there would
        // start a window drag instead of hitting the button).
        top: 26,
        left: 0,
        right: 0,
        bottom: 0,
        overflowY: "auto",
        overflowX: "hidden",
        padding: "22px 10px 10px 10px",
      }}
    >
      {children}
    </motion.div>
  );
};

export default AnimateLayout;
