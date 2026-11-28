/**
 * Units. The engine works in SI throughout: metres, seconds, kilograms,
 * radians. Golf units appear only at the edges (club data, HUD).
 */
import { PI } from "./dmath";

export const MPH = 0.44704; // metres per second per mph
export const YARD = 0.9144; // metres per yard
export const RPM = (2 * PI) / 60; // rad/s per rpm
export const DEGREE = PI / 180; // radians per degree
export const CENTIDEGREE = DEGREE / 100;

export const metresToYards = (m: number): number => m / YARD;
export const radiansToDegrees = (r: number): number => r / DEGREE;
