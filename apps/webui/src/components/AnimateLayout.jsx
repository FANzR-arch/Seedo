/*
[INPUT]  ：children (Page Content)
[OUTPUT] ：Animated Container
[POS]    ：Layout Component
[DECISION]：Encapsulate motion logic to keep App.jsx clean.
*/
import React from 'react';
import { motion } from 'framer-motion';
import { PAGE_VARIANTS, SPRING_STANDARD } from '../styles/motion';

const AnimateLayout = ({ children, className }) => {
    return (
        <motion.div
            variants={PAGE_VARIANTS}
            initial="initial"
            animate="animate"
            exit="exit"
            transition={SPRING_STANDARD}
            className={`scroll-container ${className || ''}`}
            style={{
                position: 'absolute',
                inset: 0,
                width: '100%',
                height: '100%',
                overflowY: 'auto',
                overflowX: 'hidden',
                padding: '48px 10px 10px 10px'
            }}
        >
            {children}
        </motion.div>

    );
};

export default AnimateLayout;
