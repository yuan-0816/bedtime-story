import { BigEps, IsEqualEps, RadDeg } from '../engine/geometry/geometry.js';
import { AddDiv, ClearDomElement } from '../engine/viewer/domutils.js';
import { AddSvgIconElement, IsDarkTextNeededForColor } from './utils.js';
import { Loc } from '../engine/core/localization.js';

import * as THREE from 'three';
import { ColorComponentToFloat, RGBColor } from '../engine/model/color.js';
import { IntersectionMode } from '../engine/viewer/viewermodel.js';

function GetFaceWorldNormal (intersection)
{
    let normalMatrix = new THREE.Matrix4 ();
    intersection.object.updateWorldMatrix (true, false);
    normalMatrix.extractRotation (intersection.object.matrixWorld);
    let faceNormal = intersection.face.normal.clone ();
    faceNormal.applyMatrix4 (normalMatrix);
    return faceNormal;
}

function CreateMaterial ()
{
    return new THREE.LineBasicMaterial ({
        color : 0xE8A45E,
        depthTest : false
    });
}

function CreateLineFromPoints (points, material)
{
    let geometry = new THREE.BufferGeometry ().setFromPoints (points);
    return new THREE.Line (geometry, material);
}

class Marker
{
    constructor (intersection, radius)
    {
        this.intersection = null;
        this.markerObject = new THREE.Object3D ();

        let material = CreateMaterial ();
        let circleCurve = new THREE.EllipseCurve (0.0, 0.0, radius, radius, 0.0, 2.0 * Math.PI, false, 0.0);
        this.markerObject.add (CreateLineFromPoints (circleCurve.getPoints (50), material));
        this.markerObject.add (CreateLineFromPoints ([new THREE.Vector3 (-radius, 0.0, 0.0), new THREE.Vector3 (radius, 0.0, 0.0)], material));
        this.markerObject.add (CreateLineFromPoints ([new THREE.Vector3 (0.0, -radius, 0.0), new THREE.Vector3 (0.0, radius, 0.0)], material));
        let dotMaterial = new THREE.MeshBasicMaterial ({
            color : 0xE8A45E,
            depthTest : false
        });
        let dot = new THREE.Mesh (new THREE.SphereGeometry (radius * 0.35, 8, 6), dotMaterial);
        this.markerObject.add (dot);

        this.UpdatePosition (intersection);
    }

    UpdatePosition (intersection)
    {
        this.intersection = intersection;
        let faceNormal = GetFaceWorldNormal (this.intersection);
        this.markerObject.updateMatrixWorld (true);
        this.markerObject.position.set (0.0, 0.0, 0.0);
        this.markerObject.lookAt (faceNormal);
        this.markerObject.position.set (this.intersection.point.x, this.intersection.point.y, this.intersection.point.z);
    }

    Show (show)
    {
        this.markerObject.visible = show;
    }

    GetIntersection ()
    {
        return this.intersection;
    }

    GetObject ()
    {
        return this.markerObject;
    }
}

function CalculateMarkerValues (aMarker, bMarker)
{
    const aIntersection = aMarker.GetIntersection ();
    const bIntersection = bMarker.GetIntersection ();
    let result = {
        pointsDistance : null,
        parallelFacesDistance : null,
        facesAngle : null
    };

    const aNormal = GetFaceWorldNormal (aIntersection);
    const bNormal = GetFaceWorldNormal (bIntersection);
    result.pointsDistance = aIntersection.point.distanceTo (bIntersection.point);
    result.facesAngle = aNormal.angleTo (bNormal);
    if (IsEqualEps (result.facesAngle, 0.0, BigEps) || IsEqualEps (result.facesAngle, Math.PI, BigEps)) {
        let aPlane = new THREE.Plane ().setFromNormalAndCoplanarPoint (aNormal, aIntersection.point);
        result.parallelFacesDistance = Math.abs (aPlane.distanceToPoint (bIntersection.point));
    }
    return result;
}

export class MeasureTool
{
    constructor (viewer, settings)
    {
        this.viewer = viewer;
        this.settings = settings;
        this.isActive = false;
        this.markers = [];
        this.tempMarker = null;

        this.panel = null;
        this.button = null;
        this.unit = this.GetDefaultUnit ();
    }

    GetDefaultUnit ()
    {
        try {
            let storedUnit = window.localStorage.getItem ('o3dv_measure_unit');
            if (storedUnit === 'mm' || storedUnit === 'cm' || storedUnit === 'm') {
                return storedUnit;
            }
        } catch (error) {
        }
        let configuredUnit = window.VIEWER_CONFIG && window.VIEWER_CONFIG.unit;
        if (configuredUnit === 'mm' || configuredUnit === 'cm' || configuredUnit === 'm') {
            return configuredUnit;
        }
        return 'm';
    }

    GetUnitScale ()
    {
        if (this.unit === 'mm') {
            return 1000.0;
        }
        if (this.unit === 'cm') {
            return 100.0;
        }
        return 1.0;
    }

    FormatLength (value)
    {
        let scaledValue = value * this.GetUnitScale ();
        let digits = 3;
        if (this.unit === 'cm') {
            digits = 1;
        } else if (this.unit === 'mm') {
            digits = 0;
        }
        return scaledValue.toFixed (digits) + ' ' + this.unit;
    }

    SetUnit (unit)
    {
        this.unit = unit;
        try {
            window.localStorage.setItem ('o3dv_measure_unit', unit);
        } catch (error) {
        }
        this.UpdatePanel ();
    }

    SetButton (button)
    {
        this.button = button;
    }

    IsActive ()
    {
        return this.isActive;
    }

    SetActive (isActive)
    {
        if (this.isActive === isActive) {
            return;
        }
        this.isActive = isActive;
        this.button.SetSelected (isActive);
        if (this.isActive) {
            this.panel = AddDiv (document.body, 'ov_measure_panel');
            this.UpdatePanel ();
            this.Resize ();
        } else {
            this.ClearMarkers ();
            this.panel.remove ();
        }
    }

    Click (mouseCoordinates)
    {
        let intersection = this.viewer.GetMeshIntersectionUnderMouse (IntersectionMode.MeshOnly, mouseCoordinates);
        if (intersection === null) {
            this.ClearMarkers ();
            this.UpdatePanel ();
            return;
        }

        if (this.markers.length === 2) {
            this.ClearMarkers ();
        }

        this.AddMarker (intersection);
        this.UpdatePanel ();
    }

    MouseMove (mouseCoordinates)
    {
        let intersection = this.viewer.GetMeshIntersectionUnderMouse (IntersectionMode.MeshOnly, mouseCoordinates);
        if (intersection === null) {
            if (this.tempMarker !== null) {
                this.tempMarker.Show (false);
                this.viewer.Render ();
            }
            return;
        }
        if (this.tempMarker === null) {
            this.tempMarker = this.GenerateMarker (intersection);
        }
        this.tempMarker.UpdatePosition (intersection);
        this.tempMarker.Show (true);
        this.viewer.Render ();
    }

    AddMarker (intersection)
    {
        let marker = this.GenerateMarker (intersection);
        this.markers.push (marker);
        if (this.markers.length === 2) {
            let material = CreateMaterial ();
            let aPoint = this.markers[0].GetIntersection ().point;
            let bPoint = this.markers[1].GetIntersection ().point;
            this.viewer.AddExtraObject (CreateLineFromPoints ([aPoint, bPoint], material));
            let direction = bPoint.clone ().sub (aPoint);
            let length = direction.length ();
            if (length > 0.0) {
                let cylinderRadius = Math.max (0.001, this.markerRadius * 0.12);
                let cylinderGeometry = new THREE.CylinderGeometry (cylinderRadius, cylinderRadius, length, 8, 1);
                let cylinderMaterial = new THREE.MeshBasicMaterial ({
                    color : 0xE8A45E,
                    depthTest : false
                });
                let cylinder = new THREE.Mesh (cylinderGeometry, cylinderMaterial);
                cylinder.position.copy (aPoint).add (bPoint).multiplyScalar (0.5);
                cylinder.quaternion.setFromUnitVectors (new THREE.Vector3 (0.0, 1.0, 0.0), direction.normalize ());
                this.viewer.AddExtraObject (cylinder);
            }
        }
    }

    GenerateMarker (intersection)
    {
        let boundingSphere = this.viewer.GetBoundingSphere ((meshUserData) => {
            return true;
        });

        let radius = boundingSphere.radius / 60.0;
        this.markerRadius = radius;
        let marker = new Marker (intersection, radius);
        this.viewer.AddExtraObject (marker.GetObject ());
        return marker;
    }

    UpdatePanel ()
    {
        function AddRow (panel, icon, title, value)
        {
            let row = AddDiv (panel, 'ov_measure_row');
            let svgIcon = AddSvgIconElement (row, icon, 'left_inline');
            svgIcon.title = title;
            AddDiv (row, 'ov_measure_label', title);
            AddDiv (row, 'ov_measure_value', value);
        }

        function AddUnitSelector (panel, measureTool)
        {
            let footer = AddDiv (panel, 'ov_measure_footer');
            AddDiv (footer, 'ov_measure_unit_label', Loc ('Unit'));
            let select = document.createElement ('select');
            select.className = 'ov_measure_unit_select';
            let units = [
                { value : 'mm', label : 'mm' },
                { value : 'cm', label : 'cm' },
                { value : 'm', label : 'm' }
            ];
            for (let unit of units) {
                let option = document.createElement ('option');
                option.value = unit.value;
                option.textContent = unit.label;
                if (measureTool.unit === unit.value) {
                    option.selected = true;
                }
                select.appendChild (option);
            }
            select.addEventListener ('change', () => {
                measureTool.SetUnit (select.value);
            });
            footer.appendChild (select);
        }

        ClearDomElement (this.panel);
        if (this.markers.length < 2) {
            let promptText = (this.markers.length === 0 ? Loc ('Select a point.') : Loc ('Select another point.'));
            AddDiv (this.panel, 'ov_measure_prompt', promptText);
        } else {
            let calcResult = CalculateMarkerValues (this.markers[0], this.markers[1]);
            let content = AddDiv (this.panel, 'ov_measure_content');
            if (calcResult.pointsDistance !== null) {
                AddRow (content, 'measure_distance', Loc ('Distance of points'), this.FormatLength (calcResult.pointsDistance));
            }
            if (calcResult.parallelFacesDistance !== null) {
                AddRow (content, 'measure_distance_parallel', Loc ('Distance of parallel faces'), this.FormatLength (calcResult.parallelFacesDistance));
            }
            if (calcResult.facesAngle !== null) {
                let degreeValue = calcResult.facesAngle * RadDeg;
                AddRow (content, 'measure_angle', Loc ('Angle of faces'), degreeValue.toFixed (1) + '\xB0');
            }
            AddUnitSelector (this.panel, this);
        }
        this.Resize ();
    }

    Resize ()
    {
        if (!this.isActive) {
            return;
        }
        let canvas = this.viewer.GetCanvas ();
        let canvasRect = canvas.getBoundingClientRect ();
        let panelRect = this.panel.getBoundingClientRect ();
        let canvasWidth = canvasRect.right - canvasRect.left;
        let panelWidth = panelRect.right - panelRect.left;
        this.panel.style.left = (canvasRect.left + Math.max (0, (canvasWidth - panelWidth) / 2)) + 'px';
        this.panel.style.top = (canvasRect.top + 10) + 'px';
    }

    ClearMarkers ()
    {
        this.viewer.ClearExtra ();
        this.markers = [];
        this.tempMarker = null;
    }
}


