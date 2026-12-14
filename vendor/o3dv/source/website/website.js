import { GetFileExtension, TransformFileHostUrls } from '../engine/io/fileutils.js';
import { InputFilesFromFileObjects, InputFilesFromUrls } from '../engine/import/importerfiles.js';
import { ImportErrorCode, ImportSettings } from '../engine/import/importer.js';
import { Camera, NavigationMode, ProjectionMode } from '../engine/viewer/camera.js';
import { Coord3D, CoordDistance3D } from '../engine/geometry/coord3d.js';
import { RGBColor, RGBAColor } from '../engine/model/color.js';
import { Viewer } from '../engine/viewer/viewer.js';
import { AddDomElement, ShowDomElement, SetDomElementOuterHeight, CreateDomElement, GetDomElementOuterWidth } from '../engine/viewer/domutils.js';
import { CalculatePopupPositionToScreen, ShowListPopup } from './dialogs.js';
import { HandleEvent } from './eventhandler.js';
import { HashHandler } from './hashhandler.js';
import { Navigator, Selection, SelectionType } from './navigator.js';
import { CameraSettings, Settings, Theme } from './settings.js';
import { Sidebar } from './sidebar.js';
import { ThemeHandler } from './themehandler.js';
import { ThreeModelLoaderUI } from './threemodelloaderui.js';
import { Toolbar } from './toolbar.js';
import { DownloadModel, ShowExportDialog } from './exportdialog.js';
import { ShowSnapshotDialog } from './snapshotdialog.js';
import { AddSvgIconElement, GetFilesFromDataTransfer, InstallTooltip, IsSmallWidth } from './utils.js';
import { ShowOpenUrlDialog } from './openurldialog.js';
import { ShowSharingDialog } from './sharingdialog.js';
import { GetDefaultMaterials, ReplaceDefaultMaterialsColor } from '../engine/model/modelutils.js';
import { Direction, DegRad } from '../engine/geometry/geometry.js';
import { CookieGetBoolVal, CookieSetBoolVal } from './cookiehandler.js';
import { MeasureTool } from './measuretool.js';
import { CloseAllDialogs } from './dialog.js';
import { CreateVerticalSplitter } from './splitter.js';
import { EnumeratePlugins, PluginType } from './pluginregistry.js';
import { EnvironmentSettings } from '../engine/viewer/shadingmodel.js';
import { ShadingType } from '../engine/threejs/threeutils.js';

import * as THREE from 'three';
import { IntersectionMode } from '../engine/viewer/viewermodel.js';
import { Loc } from '../engine/core/localization.js';

const WebsiteUIState =
{
    Undefined : 0,
    Intro : 1,
    Model : 2,
    Loading : 3
};

class WebsiteLayouter
{
    constructor (parameters, navigator, sidebar, viewer, measureTool)
    {
        this.parameters = parameters;
        this.navigator = navigator;
        this.sidebar = sidebar;
        this.viewer = viewer;
        this.measureTool = measureTool;
        this.limits = {
            minPanelWidth : 290,
            minCanvasWidth : 100
        };
    }

    Init ()
    {
        this.InstallSplitter (this.parameters.navigatorSplitterDiv, this.parameters.navigatorDiv, (originalWidth, xDiff) => {
            let newWidth = originalWidth + xDiff;
            this.OnSplitterDragged (newWidth - this.navigator.GetWidth (), 0);
        });

        this.InstallSplitter (this.parameters.sidebarSplitterDiv, this.parameters.sidebarDiv, (originalWidth, xDiff) => {
            let newWidth = originalWidth - xDiff;
            this.OnSplitterDragged (0, newWidth - this.sidebar.GetWidth ());
        });

        this.Resize ();
    }

    InstallSplitter (splitterDiv, resizedDiv, onSplit)
    {
        let originalWidth = null;
        CreateVerticalSplitter (splitterDiv, {
            onSplitStart : () => {
                originalWidth = GetDomElementOuterWidth (resizedDiv);
            },
            onSplit : (xDiff) => {
                onSplit (originalWidth, xDiff);
            }
        });
    }

    OnSplitterDragged (leftDiff, rightDiff)
    {
        let windowWidth = window.innerWidth;

        let navigatorWidth = this.navigator.GetWidth ();
        let sidebarWidth = this.sidebar.GetWidth ();

        let leftWidth = GetDomElementOuterWidth (this.parameters.leftContainerDiv);
        let rightWidth = GetDomElementOuterWidth (this.parameters.rightContainerDiv);

        let newLeftWidth = leftWidth + leftDiff;
        let newRightWidth = rightWidth + rightDiff;
        let contentNewWidth = windowWidth - newLeftWidth - newRightWidth;

        let isNavigatorVisible = this.navigator.IsPanelsVisible ();
        let isSidebarVisible = this.sidebar.IsPanelsVisible ();

        if (isNavigatorVisible && newLeftWidth < this.limits.minPanelWidth) {
            newLeftWidth = this.limits.minPanelWidth;
        }

        if (isSidebarVisible && newRightWidth < this.limits.minPanelWidth) {
            newRightWidth = this.limits.minPanelWidth;
        }

        if (contentNewWidth < this.limits.minCanvasWidth) {
            if (leftDiff > 0) {
                newLeftWidth = windowWidth - newRightWidth - this.limits.minCanvasWidth;
            } else if (rightDiff > 0) {
                newRightWidth = windowWidth - newLeftWidth - this.limits.minCanvasWidth;
            }
        }

        if (isNavigatorVisible) {
            let newNavigatorWidth = navigatorWidth + (newLeftWidth - leftWidth);
            this.navigator.SetWidth (newNavigatorWidth);
        }
        if (isSidebarVisible) {
            let newSidebarWidth = sidebarWidth + (newRightWidth - rightWidth);
            this.sidebar.SetWidth (newSidebarWidth);
        }

        this.Resize ();
    }

    Resize ()
    {
        let windowWidth = window.innerWidth;
        let windowHeight = window.innerHeight;
        let headerHeight = this.parameters.headerDiv.offsetHeight;

        let leftWidth = 0;
        let rightWidth = 0;
        let safetyMargin = 0;
        if (!IsSmallWidth ()) {
            leftWidth = GetDomElementOuterWidth (this.parameters.leftContainerDiv);
            rightWidth = GetDomElementOuterWidth (this.parameters.rightContainerDiv);
            safetyMargin = 1;
        }

        let contentWidth = windowWidth - leftWidth - rightWidth;
        let contentHeight = windowHeight - headerHeight;

        if (contentWidth < this.limits.minCanvasWidth) {
            let neededIncrease = this.limits.minCanvasWidth - contentWidth;

            let isNavigatorVisible = this.navigator.IsPanelsVisible ();
            let isSidebarVisible = this.sidebar.IsPanelsVisible ();

            if (neededIncrease > 0 && isNavigatorVisible) {
                let navigatorDecrease = Math.min (neededIncrease, leftWidth - this.limits.minPanelWidth);
                this.navigator.SetWidth (this.navigator.GetWidth () - navigatorDecrease);
                neededIncrease = neededIncrease - navigatorDecrease;
            }

            if (neededIncrease > 0 && isSidebarVisible) {
                let sidebarDecrease = Math.min (neededIncrease, rightWidth - this.limits.minPanelWidth);
                this.sidebar.SetWidth (this.sidebar.GetWidth () - sidebarDecrease);
            }

            leftWidth = GetDomElementOuterWidth (this.parameters.leftContainerDiv);
            rightWidth = GetDomElementOuterWidth (this.parameters.rightContainerDiv);
            contentWidth = windowWidth - leftWidth - rightWidth;
        }

        this.navigator.Resize (contentHeight);
        SetDomElementOuterHeight (this.parameters.navigatorSplitterDiv, contentHeight);

        this.sidebar.Resize (contentHeight);
        SetDomElementOuterHeight (this.parameters.sidebarSplitterDiv, contentHeight);

        SetDomElementOuterHeight (this.parameters.introDiv, contentHeight);
        this.viewer.Resize (contentWidth - safetyMargin, contentHeight);

        this.measureTool.Resize ();
    }
}

export class Website
{
    constructor (parameters)
    {
        this.parameters = parameters;
        this.settings = new Settings (Theme.Light);
        this.cameraSettings = new CameraSettings ();
        this.viewer = new Viewer ();
        this.measureTool = new MeasureTool (this.viewer, this.settings);
        this.hashHandler = new HashHandler ();
        this.toolbar = new Toolbar (this.parameters.toolbarDiv);
        this.navigator = new Navigator (this.parameters.navigatorDiv);
        this.sidebar = new Sidebar (this.parameters.sidebarDiv, this.settings);
        this.modelLoaderUI = new ThreeModelLoaderUI ();
        this.themeHandler = new ThemeHandler ();
        this.highlightColor = new RGBColor (142, 201, 240);
        this.uiState = WebsiteUIState.Undefined;
        this.layouter = new WebsiteLayouter (this.parameters, this.navigator, this.sidebar, this.viewer, this.measureTool);
        this.model = null;
    }

    Load ()
    {
        this.settings.LoadFromCookies ();
        this.settings.themeId = Theme.Dark;
        this.settings.backgroundColor = new RGBAColor (16, 13, 24, 255);
        this.settings.backgroundIsEnvMap = false;
        this.cameraSettings.LoadFromCookies ();
        this.cameraSettings.navigationMode = NavigationMode.FreeOrbit;

        this.SwitchTheme (this.settings.themeId, false);
        HandleEvent ('theme_on_load', this.settings.themeId === Theme.Light ? 'light' : 'dark');

        EnumeratePlugins (PluginType.Header, (plugin) => {
            plugin.registerButtons ({
                createHeaderButton : (icon, title, link) => {
                    this.CreateHeaderButton (icon, title, link);
                }
            });
        });

        this.InitViewer ();
        this.InitToolbar ();
        this.InitDragAndDrop ();
        this.InitSidebar ();
        this.InitNavigator ();

        this.viewer.SetMouseClickHandler (this.OnModelClicked.bind (this));
        this.viewer.SetMouseMoveHandler (this.OnModelMouseMoved.bind (this));
        this.viewer.SetContextMenuHandler (this.OnModelContextMenu.bind (this));

        this.layouter.Init ();
        this.SetUIState (WebsiteUIState.Intro);

        this.hashHandler.SetEventListener (this.OnHashChange.bind (this));
        this.OnHashChange ();

        window.addEventListener ('resize', () => {
			this.layouter.Resize ();
		});
    }

    HasLoadedModel ()
    {
        return this.model !== null;
    }

    SetUIState (uiState)
    {
        function ShowOnlyOnModelElements (show)
        {
            let root = document.querySelector (':root');
            root.style.setProperty ('--ov_only_on_model_display', show ? 'inherit' : 'none');
        }

        if (this.uiState === uiState) {
            return;
        }

        this.uiState = uiState;
        if (this.uiState === WebsiteUIState.Intro) {
            ShowDomElement (this.parameters.introDiv, true);
            ShowDomElement (this.parameters.headerDiv, true);
            ShowDomElement (this.parameters.mainDiv, false);
            ShowOnlyOnModelElements (false);
        } else if (this.uiState === WebsiteUIState.Model) {
            ShowDomElement (this.parameters.introDiv, false);
            ShowDomElement (this.parameters.headerDiv, true);
            ShowDomElement (this.parameters.mainDiv, true);
            ShowOnlyOnModelElements (true);
            this.UpdatePanelsVisibility ();
        } else if (this.uiState === WebsiteUIState.Loading) {
            ShowDomElement (this.parameters.introDiv, false);
            ShowDomElement (this.parameters.headerDiv, true);
            ShowDomElement (this.parameters.mainDiv, false);
            ShowOnlyOnModelElements (false);
        }

        this.layouter.Resize ();
    }

    ClearModel ()
    {
        CloseAllDialogs ();

        this.model = null;
        this.viewer.Clear ();

        this.parameters.fileNameDiv.innerHTML = '';

        this.navigator.Clear ();
        this.sidebar.Clear ();

        this.measureTool.SetActive (false);
    }

    OnModelLoaded (importResult, threeObject)
    {
        this.model = importResult.model;
        this.parameters.fileNameDiv.innerHTML = importResult.mainFile;
        this.viewer.SetMainObject (threeObject);
        const upAxis = (window.VIEWER_CONFIG && window.VIEWER_CONFIG.upAxis) || 'Y';
        this.viewer.SetUpVector (upAxis === 'Z' ? Direction.Z : Direction.Y, false);
        const shading = (window.VIEWER_CONFIG && window.VIEWER_CONFIG.shading) || 'auto';
        if (shading === 'phong') {
            this.viewer.shadingModel.SetShadingType (ShadingType.Phong);
        } else if (shading === 'physical') {
            this.viewer.shadingModel.SetShadingType (ShadingType.Physical);
        }
        this.rawBoundingBox = this.viewer.GetBoundingBox (() => true);
        this.AnalyzeModel ();
        this.fitBoundingSphere = this.CreateBoundingSphere (this.sectionBoundingBox);
        this.navigator.FillTree (importResult);
        this.sidebar.UpdateControlsVisibility ();
        this.FitModelToWindow (true);
        this.ApplyInitialView ();
        this.InitSection ();
        window.dispatchEvent (new CustomEvent ('o3dv-model-loaded'));
    }

    ComputeRobustBoundingBox (trim)
    {
        let xs = [];
        let ys = [];
        let zs = [];
        let vector = new THREE.Vector3 ();
        this.viewer.scene.traverse ((object) => {
            if (!object.isMesh || !object.geometry || !object.geometry.attributes || !object.geometry.attributes.position) {
                return;
            }
            object.updateWorldMatrix (true, false);
            let position = object.geometry.attributes.position;
            for (let i = 0; i < position.count; i++) {
                vector.fromBufferAttribute (position, i).applyMatrix4 (object.matrixWorld);
                xs.push (vector.x);
                ys.push (vector.y);
                zs.push (vector.z);
            }
        });
        if (xs.length === 0) {
            return null;
        }
        function Quantile (values, p) {
            values.sort ((a, b) => a - b);
            let index = Math.min (values.length - 1, Math.max (0, Math.floor (values.length * p)));
            return values[index];
        }
        return new THREE.Box3 (
            new THREE.Vector3 (Quantile (xs, trim), Quantile (ys, trim), Quantile (zs, trim)),
            new THREE.Vector3 (Quantile (xs, 1.0 - trim), Quantile (ys, 1.0 - trim), Quantile (zs, 1.0 - trim))
        );
    }

    CreateBoundingSphere (boundingBox)
    {
        if (boundingBox === null) {
            return null;
        }
        let center = new THREE.Vector3 ();
        let size = new THREE.Vector3 ();
        boundingBox.getCenter (center);
        boundingBox.getSize (size);
        return {
            center : new Coord3D (center.x, center.y, center.z),
            radius : size.length () / 2.0
        };
    }

    AnalyzeModel ()
    {
        this.sectionBoundingBox = this.ComputeRobustBoundingBox (0.01);
        if (this.sectionBoundingBox === null) {
            this.sectionBoundingBox = this.rawBoundingBox;
        }
        this.roomBox = this.sectionBoundingBox !== null ? this.sectionBoundingBox.clone () : null;
        this.floorClusterTop = this.sectionBoundingBox !== null ? this.sectionBoundingBox.min.y : 0.0;
        this.sectionHeight = 1.0;
        if (this.sectionBoundingBox === null) {
            return;
        }

        let size = new THREE.Vector3 ();
        this.sectionBoundingBox.getSize (size);
        this.sectionHeight = Math.max (0.001, size.y);

        let bins = new Map ();
        let vectorA = new THREE.Vector3 ();
        let vectorB = new THREE.Vector3 ();
        let vectorC = new THREE.Vector3 ();
        let edge1 = new THREE.Vector3 ();
        let edge2 = new THREE.Vector3 ();
        let normal = new THREE.Vector3 ();
        this.viewer.scene.traverse ((object) => {
            if (!object.isMesh || !object.geometry || !object.geometry.attributes || !object.geometry.attributes.position) {
                return;
            }
            object.updateWorldMatrix (true, false);
            let position = object.geometry.attributes.position;
            let index = object.geometry.index;
            let count = index !== null ? index.count : position.count;
            for (let i = 0; i + 2 < count; i += 3) {
                let ia = index !== null ? index.getX (i) : i;
                let ib = index !== null ? index.getX (i + 1) : i + 1;
                let ic = index !== null ? index.getX (i + 2) : i + 2;
                vectorA.fromBufferAttribute (position, ia).applyMatrix4 (object.matrixWorld);
                vectorB.fromBufferAttribute (position, ib).applyMatrix4 (object.matrixWorld);
                vectorC.fromBufferAttribute (position, ic).applyMatrix4 (object.matrixWorld);
                edge1.subVectors (vectorB, vectorA);
                edge2.subVectors (vectorC, vectorA);
                normal.crossVectors (edge1, edge2);
                let length = normal.length ();
                if (length === 0.0) {
                    continue;
                }
                if (Math.abs (normal.y / length) < 0.7) {
                    continue;
                }
                let area = length / 2.0;
                let centerY = (vectorA.y + vectorB.y + vectorC.y) / 3.0;
                let key = Math.round (centerY / 0.1) * 0.1;
                bins.set (key, (bins.get (key) || 0.0) + area);
            }
        });

        if (bins.size > 0) {
            let entries = Array.from (bins.entries ());
            let maxArea = 0.0;
            for (let entry of entries) {
                maxArea = Math.max (maxArea, entry[1]);
            }
            entries.sort ((a, b) => a[0] - b[0]);
            let startIndex = -1;
            for (let i = 0; i < entries.length; i++) {
                if (entries[i][1] >= maxArea * 0.1) {
                    startIndex = i;
                    break;
                }
            }
            if (startIndex !== -1) {
                let topY = entries[startIndex][0];
                for (let i = startIndex + 1; i < entries.length; i++) {
                    if (entries[i][0] > topY + 0.6) {
                        break;
                    }
                    if (entries[i][1] >= maxArea * 0.03) {
                        topY = entries[i][0];
                    }
                }
                this.floorClusterTop = topY;
            }
        }
    }

    ApplyInitialView ()
    {
        let config = window.VIEWER_CONFIG;
        if (!config || !config.initialView) {
            return;
        }
        let camera = this.viewer.GetCamera ();
        if (camera === null) {
            return;
        }

        let elevation = (config.initialView.elevation !== undefined ? config.initialView.elevation : 55.0) * DegRad;
        let azimuth = (config.initialView.azimuth !== undefined ? config.initialView.azimuth : 45.0) * DegRad;
        let distance = CoordDistance3D (camera.eye, camera.center);

        let direction = null;
        let up = null;
        if (config.upAxis === 'Z') {
            direction = new Coord3D (
                Math.cos (elevation) * Math.cos (azimuth),
                Math.cos (elevation) * Math.sin (azimuth),
                Math.sin (elevation)
            );
            up = new Coord3D (0.0, 0.0, 1.0);
        } else {
            direction = new Coord3D (
                Math.cos (elevation) * Math.cos (azimuth),
                Math.sin (elevation),
                Math.cos (elevation) * Math.sin (azimuth)
            );
            up = new Coord3D (0.0, 1.0, 0.0);
        }

        let eye = camera.center.Clone ().Offset (direction, distance);
        this.viewer.SetCamera (new Camera (eye, camera.center.Clone (), up, camera.fov));
    }

    InitSection ()
    {
        let config = window.VIEWER_CONFIG;
        this.modelBoundingBox = this.sectionBoundingBox || this.viewer.GetBoundingBox (() => true);
        this.section = {
            userEnabled : !!(config && config.sectionEnabled),
            mode : (config && config.sectionMode === 'floor') ? 'floor' : 'ceiling',
            depth : (config && config.sectionDepth !== undefined) ? config.sectionDepth : 0.1,
            inside : false,
            active : false,
            splitY : 0.0
        };
        this.lastSectionStateKey = null;
        this.PrepareSectionMaterials ();
        this.UpdateSectionCulling (true);
        this.viewer.Render ();
    }

    PrepareSectionMaterials ()
    {
        this.sectionUniforms = [];
        let patchedMaterials = new Set ();
        this.viewer.scene.traverse ((object) => {
            if (!object.isMesh || !object.material) {
                return;
            }
            let materials = Array.isArray (object.material) ? object.material : [object.material];
            for (let material of materials) {
                if (!material || patchedMaterials.has (material) || material.userData.sectionPatched) {
                    continue;
                }
                patchedMaterials.add (material);
                this.PatchSectionMaterial (material);
            }
        });
    }

    PatchSectionMaterial (material)
    {
        let uniforms = {
            uSectionEnabled : { value : 0.0 },
            uSectionMode : { value : 0.0 },
            uSectionSplitY : { value : 0.0 }
        };
        material.userData.sectionUniforms = uniforms;
        material.userData.sectionPatched = true;
        material.onBeforeCompile = (shader) => {
            shader.uniforms.uSectionEnabled = uniforms.uSectionEnabled;
            shader.uniforms.uSectionMode = uniforms.uSectionMode;
            shader.uniforms.uSectionSplitY = uniforms.uSectionSplitY;
            shader.vertexShader = 'varying vec3 vSectionWorldPosition;\nvarying vec3 vSectionWorldNormal;\n' + shader.vertexShader;
            shader.vertexShader = shader.vertexShader.replace (
                '#include <worldpos_vertex>',
                '#include <worldpos_vertex>\n' +
                'vSectionWorldPosition = (modelMatrix * vec4(transformed, 1.0)).xyz;\n' +
                'vSectionWorldNormal = normalize(mat3(modelMatrix) * objectNormal);'
            );
            shader.fragmentShader = 'uniform float uSectionEnabled;\nuniform float uSectionMode;\nuniform float uSectionSplitY;\nvarying vec3 vSectionWorldPosition;\nvarying vec3 vSectionWorldNormal;\n' + shader.fragmentShader;
            shader.fragmentShader = shader.fragmentShader.replace (
                '#include <clipping_planes_fragment>',
                '#include <clipping_planes_fragment>\n' +
                'if (uSectionEnabled > 0.5) {\n' +
                '    vec3 sectionNormal = normalize(vSectionWorldNormal);\n' +
                '    if (abs(sectionNormal.y) >= 0.65) {\n' +
                '        if (uSectionMode < 0.5) {\n' +
                '            if (vSectionWorldPosition.y > uSectionSplitY) discard;\n' +
                '        } else {\n' +
                '            if (vSectionWorldPosition.y < uSectionSplitY) discard;\n' +
                '        }\n' +
                '    }\n' +
                '}\n'
            );
        };
        material.needsUpdate = true;
        this.sectionUniforms.push (uniforms);
    }

    UpdateSectionCulling (force)
    {
        if (!this.section || this.roomBox === null) {
            for (let uniforms of this.sectionUniforms) {
                uniforms.uSectionEnabled.value = 0.0;
            }
            return;
        }

        let camera = this.viewer.GetCamera ();
        if (camera === null) {
            for (let uniforms of this.sectionUniforms) {
                uniforms.uSectionEnabled.value = 0.0;
            }
            return;
        }

        let eye = new THREE.Vector3 (camera.eye.x, camera.eye.y, camera.eye.z);
        let inside = this.roomBox.containsPoint (eye);
        let active = this.section.userEnabled && !inside;
        this.section.inside = inside;
        this.section.active = active;

        let splitY = this.floorClusterTop + this.section.depth * this.sectionHeight;
        this.section.splitY = splitY;

        for (let uniforms of this.sectionUniforms) {
            uniforms.uSectionEnabled.value = active ? 1.0 : 0.0;
            uniforms.uSectionMode.value = this.section.mode === 'floor' ? 1.0 : 0.0;
            uniforms.uSectionSplitY.value = splitY;
        }

        this.NotifySectionState (force);
    }

    IsSectionIntersectionVisible (intersection)
    {
        if (!this.section || !this.section.active || this.section.inside || !intersection.face) {
            return true;
        }
        let normal = intersection.face.normal.clone ().transformDirection (intersection.object.matrixWorld);
        if (Math.abs (normal.y) < 0.65) {
            return true;
        }
        if (this.section.mode === 'floor') {
            return intersection.point.y >= this.section.splitY;
        }
        return intersection.point.y <= this.section.splitY;
    }

    NotifySectionState (force)
    {
        if (!this.section) {
            return;
        }
        let stateKey = [
            this.section.userEnabled ? '1' : '0',
            this.section.inside ? '1' : '0',
            this.section.active ? '1' : '0',
            this.section.mode,
            this.section.depth.toFixed (3)
        ].join ('|');
        if (!force && stateKey === this.lastSectionStateKey) {
            return;
        }
        this.lastSectionStateKey = stateKey;
        window.dispatchEvent (new CustomEvent ('o3dv-section-state', {
            detail : {
                userEnabled : this.section.userEnabled,
                inside : this.section.inside,
                active : this.section.active,
                mode : this.section.mode,
                depth : this.section.depth,
                splitY : this.section.splitY
            }
        }));
    }

    ToggleSectionCut ()
    {
        if (!this.section) {
            return false;
        }
        this.section.userEnabled = !this.section.userEnabled;
        this.UpdateSectionCulling (true);
        this.viewer.Render ();
        return this.section.userEnabled;
    }

    SetSectionDepth (depth)
    {
        if (!this.section) {
            return;
        }
        this.section.depth = Math.max (0.0, Math.min (0.5, depth));
        this.UpdateSectionCulling (true);
        this.viewer.Render ();
    }

    SetSectionMode (mode)
    {
        if (!this.section) {
            return;
        }
        this.section.mode = mode === 'floor' ? 'floor' : 'ceiling';
        this.UpdateSectionCulling (true);
        this.viewer.Render ();
    }

    GetSectionState ()
    {
        if (!this.section) {
            return null;
        }
        return {
            userEnabled : this.section.userEnabled,
            inside : this.section.inside,
            active : this.section.active,
            mode : this.section.mode,
            depth : this.section.depth,
            splitY : this.section.splitY
        };
    }

    IsSectionCutEnabled ()
    {
        return this.section !== null && this.section.userEnabled;
    }

    IsSectionCutActive ()
    {
        return this.section !== null && this.section.active;
    }

    OnModelClicked (button, mouseCoordinates)
    {
        if (button !== 1) {
            return;
        }

        if (this.measureTool.IsActive ()) {
            this.measureTool.Click (mouseCoordinates);
        }
    }

    OnModelMouseMoved (mouseCoordinates)
    {
        if (this.measureTool.IsActive ()) {
            this.measureTool.MouseMove (mouseCoordinates);
        }
    }

    OnModelContextMenu (globalMouseCoordinates, mouseCoordinates)
    {
        let meshUserData = this.viewer.GetMeshUserDataUnderMouse (IntersectionMode.MeshAndLine, mouseCoordinates);
        let items = [];
        if (meshUserData === null) {
            items.push ({
                name : Loc ('Fit model to window'),
                icon : 'fit',
                onClick : () => {
                    this.FitModelToWindow (false);
                }
            });
            if (this.navigator.HasHiddenMesh ()) {
                items.push ({
                    name : Loc ('Show all meshes'),
                    icon : 'visible',
                    onClick : () => {
                        this.navigator.ShowAllMeshes (true);
                    }
                });
            }
        } else {
            items.push ({
                name : Loc ('Hide mesh'),
                icon : 'hidden',
                onClick : () => {
                    this.navigator.ToggleMeshVisibility (meshUserData.originalMeshInstance.id);
                }
            });
            items.push ({
                name : Loc ('Fit mesh to window'),
                icon : 'fit',
                onClick : () => {
                    this.navigator.FitMeshToWindow (meshUserData.originalMeshInstance.id);
                }
            });
            if (this.navigator.MeshItemCount () > 1) {
                let isMeshIsolated = this.navigator.IsMeshIsolated (meshUserData.originalMeshInstance.id);
                items.push ({
                    name : isMeshIsolated ? Loc ('Remove isolation') : Loc ('Isolate mesh'),
                    icon : isMeshIsolated ? 'deisolate' : 'isolate',
                    onClick : () => {
                        if (isMeshIsolated) {
                            this.navigator.ShowAllMeshes (true);
                        } else {
                            this.navigator.IsolateMesh (meshUserData.originalMeshInstance.id);
                        }
                    }
                });
            }
        }
        ShowListPopup (items, {
            calculatePosition : (contentDiv) => {
                return CalculatePopupPositionToScreen (globalMouseCoordinates, contentDiv);
            },
            onClick : (index) => {
                let clickedItem = items[index];
                clickedItem.onClick ();
            }
        });
    }

    OnHashChange ()
    {
        if (this.hashHandler.HasHash ()) {
            let urls = this.hashHandler.GetModelFilesFromHash ();
            if (urls === null) {
                return;
            }
            TransformFileHostUrls (urls);
            let importSettings = new ImportSettings ();
            importSettings.defaultLineColor = this.settings.defaultLineColor;
            importSettings.defaultColor = this.settings.defaultColor;
            let defaultColor = this.hashHandler.GetDefaultColorFromHash ();
            if (defaultColor !== null) {
                importSettings.defaultColor = defaultColor;
            }
            HandleEvent ('model_load_started', 'hash');
            this.LoadModelFromUrlList (urls, importSettings);
        } else {
            this.ClearModel ();
            this.SetUIState (WebsiteUIState.Intro);
        }
    }

    OpenFileBrowserDialog ()
    {
        this.parameters.fileInput.click ();
    }

    FitModelToWindow (onLoad)
    {
        let animation = !onLoad;
        let boundingSphere = this.fitBoundingSphere;
        if (boundingSphere === null || boundingSphere === undefined) {
            boundingSphere = this.viewer.GetBoundingSphere ((meshUserData) => {
                return this.navigator.IsMeshVisible (meshUserData.originalMeshInstance.id);
            });
        }
        if (boundingSphere === null) {
            return;
        }
        if (onLoad) {
            this.viewer.AdjustClippingPlanesToSphere (boundingSphere);
        }
        let fitScale = (window.VIEWER_CONFIG && window.VIEWER_CONFIG.fitScale) || 1.0;
        let fitSphere = boundingSphere;
        if (fitScale !== 1.0) {
            fitSphere = {
                center : boundingSphere.center,
                radius : boundingSphere.radius * fitScale
            };
        }
        this.viewer.FitSphereToWindow (fitSphere, animation);
    }

    FitMeshToWindow (meshInstanceId)
    {
        let boundingSphere = this.viewer.GetBoundingSphere ((meshUserData) => {
            return meshUserData.originalMeshInstance.id.IsEqual (meshInstanceId);
        });
        this.viewer.FitSphereToWindow (boundingSphere, true);
    }

    FitMeshesToWindow (meshInstanceIdSet)
    {
        let meshInstanceIdKeys = new Set ();
        for (let meshInstanceId of meshInstanceIdSet) {
            meshInstanceIdKeys.add (meshInstanceId.GetKey ());
        }
        let boundingSphere = this.viewer.GetBoundingSphere ((meshUserData) => {
            return meshInstanceIdKeys.has (meshUserData.originalMeshInstance.id.GetKey ());
        });
        this.viewer.FitSphereToWindow (boundingSphere, true);
    }

    UpdateMeshesVisibility ()
    {
        this.viewer.SetMeshesVisibility ((meshUserData) => {
            return this.navigator.IsMeshVisible (meshUserData.originalMeshInstance.id);
        });
    }

    UpdateMeshesSelection ()
    {
        let selectedMeshId = this.navigator.GetSelectedMeshId ();
        this.viewer.SetMeshesHighlight (this.highlightColor, (meshUserData) => {
            if (selectedMeshId !== null && meshUserData.originalMeshInstance.id.IsEqual (selectedMeshId)) {
                return true;
            }
            return false;
        });
    }

    LoadModelFromUrlList (urls, settings)
    {
        let inputFiles = InputFilesFromUrls (urls);
        this.LoadModelFromInputFiles (inputFiles, settings);
        this.ClearHashIfNotOnlyUrlList ();
    }

    LoadModelFromFileList (files)
    {
        let importSettings = new ImportSettings ();
        importSettings.defaultLineColor = this.settings.defaultLineColor;
        importSettings.defaultColor = this.settings.defaultColor;
        let inputFiles = InputFilesFromFileObjects (files);
        this.LoadModelFromInputFiles (inputFiles, importSettings);
        this.ClearHashIfNotOnlyUrlList ();
    }

    LoadModelFromInputFiles (files, settings)
    {
        this.modelLoaderUI.LoadModel (files, settings, {
            onStart : () =>
            {
                this.SetUIState (WebsiteUIState.Loading);
                this.ClearModel ();
            },
            onFinish : (importResult, threeObject) =>
            {
                this.SetUIState (WebsiteUIState.Model);
                this.OnModelLoaded (importResult, threeObject);
                let importedExtension = GetFileExtension (importResult.mainFile);
                HandleEvent ('model_loaded', importedExtension);
            },
            onRender : () =>
            {
                this.viewer.Render ();
            },
            onError : (importError) =>
            {
                this.SetUIState (WebsiteUIState.Intro);
                let extensionStr = null;
                if (importError.mainFile !== null) {
                    extensionStr = GetFileExtension (importError.mainFile);
                } else {
                    let extensions = [];
                    let importer = this.modelLoaderUI.GetImporter ();
                    let fileList = importer.GetFileList ().GetFiles ();
                    for (let i = 0; i < fileList.length; i++) {
                        let extension = fileList[i].extension;
                        extensions.push (extension);
                    }
                    extensionStr = extensions.join (',');
                }
                if (importError.code === ImportErrorCode.NoImportableFile) {
                    HandleEvent ('no_importable_file', extensionStr);
                } else if (importError.code === ImportErrorCode.FailedToLoadFile) {
                    HandleEvent ('failed_to_load_file', extensionStr);
                } else if (importError.code === ImportErrorCode.ImportFailed) {
                    HandleEvent ('import_failed', extensionStr, {
                        error_message : importError.message
                    });
                }
            }
        });
    }

    ClearHashIfNotOnlyUrlList ()
    {
        let importer = this.modelLoaderUI.GetImporter ();
        let isOnlyUrl = importer.GetFileList ().IsOnlyUrlSource ();
        if (!isOnlyUrl && this.hashHandler.HasHash ()) {
            this.hashHandler.SkipNextEventHandler ();
            this.hashHandler.ClearHash ();
        }
    }

    UpdateEdgeDisplay ()
    {
        this.settings.SaveToCookies ();
        this.viewer.SetEdgeSettings (this.settings.edgeSettings);
    }

    UpdateEnvironmentMap ()
    {
        let envMapPath = 'assets/envmaps/' + this.settings.environmentMapName + '/';
        let envMapTextures = [
            envMapPath + 'posx.jpg',
            envMapPath + 'negx.jpg',
            envMapPath + 'posy.jpg',
            envMapPath + 'negy.jpg',
            envMapPath + 'posz.jpg',
            envMapPath + 'negz.jpg'
        ];
        let environmentSettings = new EnvironmentSettings (envMapTextures, this.settings.backgroundIsEnvMap);
        this.viewer.SetEnvironmentMapSettings (environmentSettings);
    }

    SwitchTheme (newThemeId, resetColors)
    {
        this.settings.themeId = newThemeId;
        this.themeHandler.SwitchTheme (this.settings.themeId);
        if (resetColors) {
            let defaultSettings = new Settings (this.settings.themeId);
            this.settings.backgroundColor = defaultSettings.backgroundColor;
            this.settings.defaultLineColor = defaultSettings.defaultLineColor;
            this.settings.defaultColor = defaultSettings.defaultColor;
            this.sidebar.UpdateControlsStatus ();

            this.viewer.SetBackgroundColor (this.settings.backgroundColor);
            let modelLoader = this.modelLoaderUI.GetModelLoader ();
            if (modelLoader.GetDefaultMaterials () !== null) {
                ReplaceDefaultMaterialsColor (this.model, this.settings.defaultColor, this.settings.defaultLineColor);
                modelLoader.ReplaceDefaultMaterialsColor (this.settings.defaultColor, this.settings.defaultLineColor);
            }
        }

        this.settings.SaveToCookies ();
    }

    InitViewer ()
    {
        let canvas = AddDomElement (this.parameters.viewerDiv, 'canvas');
        this.viewer.Init (canvas);
        this.viewer.SetMeshIntersectionFilter ((intersection) => this.IsSectionIntersectionVisible (intersection));
        this.modelBoundingBox = null;
        this.roomBox = null;
        this.sectionBoundingBox = null;
        this.section = null;
        this.sectionUniforms = [];
        this.floorClusterTop = 0.0;
        this.sectionHeight = 1.0;
        this.lastSectionStateKey = null;
        this.viewer.SetBeforeRenderCallback (() => {
            this.UpdateSectionCulling (false);
        });
        this.viewer.SetEdgeSettings (this.settings.edgeSettings);
        this.viewer.SetBackgroundColor (this.settings.backgroundColor);
        this.viewer.SetNavigationMode (this.cameraSettings.navigationMode);
        this.viewer.SetProjectionMode (this.cameraSettings.projectionMode);
        this.UpdateEnvironmentMap ();
    }

    InitToolbar ()
    {
        function AddButton (toolbar, imageName, imageTitle, classNames, onClick)
        {
            let button = toolbar.AddImageButton (imageName, imageTitle, () => {
                onClick ();
            });
            for (let className of classNames) {
                button.AddClass (className);
            }
            return button;
        }

        function AddPushButton (toolbar, imageName, imageTitle, classNames, onClick)
        {
            let button = toolbar.AddImagePushButton (imageName, imageTitle, false, (isSelected) => {
                onClick (isSelected);
            });
            for (let className of classNames) {
                button.AddClass (className);
            }
            return button;
        }

        function AddRadioButton (toolbar, imageNames, imageTitles, selectedIndex, classNames, onClick)
        {
            let imageData = [];
            for (let i = 0; i < imageNames.length; i++) {
                let imageName = imageNames[i];
                let imageTitle = imageTitles[i];
                imageData.push ({
                    image : imageName,
                    title : imageTitle
                });
            }
            let buttons = toolbar.AddImageRadioButton (imageData, selectedIndex, (buttonIndex) => {
                onClick (buttonIndex);
            });
            for (let className of classNames) {
                for (let button of buttons) {
                    button.AddClass (className);
                }
            }
        }

        function AddSeparator (toolbar, classNames)
        {
            let separator = toolbar.AddSeparator ();
            if (classNames !== null) {
                for (let className of classNames) {
                    separator.classList.add (className);
                }
            }
        }

        let projectionModeIndex = (this.cameraSettings.projectionMode === ProjectionMode.Perspective ? 0 : 1);

        AddButton (this.toolbar, 'fit', Loc ('Fit model to window'), ['only_on_model'], () => {
            this.FitModelToWindow (false);
        });
        AddSeparator (this.toolbar, ['only_full_width', 'only_on_model']);
        AddRadioButton (this.toolbar, ['camera_perspective', 'camera_orthographic'], [Loc ('Perspective camera'), Loc ('Orthographic camera')], projectionModeIndex, ['only_full_width', 'only_on_model'], (buttonIndex) => {
            if (buttonIndex === 0) {
                this.cameraSettings.projectionMode = ProjectionMode.Perspective;
            } else if (buttonIndex === 1) {
                this.cameraSettings.projectionMode = ProjectionMode.Orthographic;
            }
            this.cameraSettings.SaveToCookies ();
            this.viewer.SetProjectionMode (this.cameraSettings.projectionMode);
            this.sidebar.UpdateControlsVisibility ();
        });
        AddSeparator (this.toolbar, ['only_on_model']);
        let measureToolButton = AddPushButton (this.toolbar, 'measure', Loc ('Measure'), ['only_on_model'], (isSelected) => {
            HandleEvent ('measure_tool_activated', isSelected ? 'on' : 'off');
            this.navigator.SetSelection (null);
            this.measureTool.SetActive (isSelected);
        });
        this.measureTool.SetButton (measureToolButton);

        EnumeratePlugins (PluginType.Toolbar, (plugin) => {
            plugin.registerButtons ({
                createSeparator : (classNames) => {
                    AddSeparator (this.toolbar, classNames);
                },
                createButton : (icon, title, classNames, onClick) => {
                    AddButton (this.toolbar, icon, title, classNames, onClick);
                },
                getModel : () => {
                    return this.model;
                }
            });
        });

        this.parameters.fileInput.addEventListener ('change', (ev) => {
            if (ev.target.files.length > 0) {
                HandleEvent ('model_load_started', 'open_file');
                this.LoadModelFromFileList (ev.target.files);
            }
        });
    }

    InitDragAndDrop ()
    {
        window.addEventListener ('dragstart', (ev) => {
            ev.preventDefault ();
        }, false);

        window.addEventListener ('dragover', (ev) => {
            ev.stopPropagation ();
            ev.preventDefault ();
            ev.dataTransfer.dropEffect = 'copy';
        }, false);

        window.addEventListener ('drop', (ev) => {
            ev.stopPropagation ();
            ev.preventDefault ();
            GetFilesFromDataTransfer (ev.dataTransfer, (files) => {
                if (files.length > 0) {
                    HandleEvent ('model_load_started', 'drop');
                    this.LoadModelFromFileList (files);
                }
            });
        }, false);
    }

    InitSidebar ()
    {
        this.sidebar.Init ({
            getShadingType : () => {
                return this.viewer.GetShadingType ();
            },
            getProjectionMode : () => {
                return this.viewer.GetProjectionMode ();
            },
            getDefaultMaterials : () => {
                return GetDefaultMaterials (this.model);
            },
            onEnvironmentMapChanged : () => {
                this.settings.SaveToCookies ();
                this.UpdateEnvironmentMap ();
                if (this.measureTool.IsActive ()) {
                    this.measureTool.UpdatePanel ();
                }
            },
            onBackgroundColorChanged : () => {
                this.settings.SaveToCookies ();
                this.viewer.SetBackgroundColor (this.settings.backgroundColor);
                if (this.measureTool.IsActive ()) {
                    this.measureTool.UpdatePanel ();
                }
            },
            onDefaultColorChanged : () => {
                this.settings.SaveToCookies ();
                let modelLoader = this.modelLoaderUI.GetModelLoader ();
                if (modelLoader.GetDefaultMaterials () !== null) {
                    ReplaceDefaultMaterialsColor (this.model, this.settings.defaultColor, this.settings.defaultLineColor);
                    modelLoader.ReplaceDefaultMaterialsColor (this.settings.defaultColor, this.settings.defaultLineColor);
                }
                this.viewer.Render ();
            },
            onEdgeDisplayChanged : () => {
                HandleEvent ('edge_display_changed', this.settings.showEdges ? 'on' : 'off');
                this.UpdateEdgeDisplay ();
            },
            onResizeRequested : () => {
                this.layouter.Resize ();
            },
            onShowHidePanels : (show) => {
                ShowDomElement (this.parameters.sidebarSplitterDiv, show);
                CookieSetBoolVal ('ov_show_sidebar', show);
            }
        });
    }

    InitNavigator ()
    {
        function GetMeshUserDataArray (viewer, meshInstanceId)
        {
            let userDataArr = [];
            viewer.EnumerateMeshesAndLinesUserData ((meshUserData) => {
                if (meshUserData.originalMeshInstance.id.IsEqual (meshInstanceId)) {
                    userDataArr.push (meshUserData);
                }
            });
            return userDataArr;
        }

        function GetMeshesForMaterial (viewer, materialIndex)
        {
            let usedByMeshes = [];
            viewer.EnumerateMeshesAndLinesUserData ((meshUserData) => {
                if (materialIndex === null || meshUserData.originalMaterials.indexOf (materialIndex) !== -1) {
                    usedByMeshes.push (meshUserData.originalMeshInstance);
                }
            });
            return usedByMeshes;
        }

        function GetMaterialReferenceInfo (model, materialIndex)
        {
            const material = model.GetMaterial (materialIndex);
            return {
                index : materialIndex,
                name : material.name,
                color : material.color.Clone ()
            };
        }

        function GetMaterialsForMesh (viewer, model, meshInstanceId)
        {
            let usedMaterials = [];
            if (meshInstanceId === null) {
                for (let materialIndex = 0; materialIndex < model.MaterialCount (); materialIndex++) {
                    usedMaterials.push (GetMaterialReferenceInfo (model, materialIndex));
                }
            } else {
                let userDataArr = GetMeshUserDataArray (viewer, meshInstanceId);
                let addedMaterialIndices = new Set ();
                for (let userData of userDataArr) {
                    for (let materialIndex of userData.originalMaterials) {
                        if (addedMaterialIndices.has (materialIndex)) {
                            continue;
                        }
                        usedMaterials.push (GetMaterialReferenceInfo (model, materialIndex));
                        addedMaterialIndices.add (materialIndex);
                    }
                }
            }
            usedMaterials.sort ((a, b) => {
                return a.index - b.index;
            });
            return usedMaterials;
        }

        this.navigator.Init ({
            openFileBrowserDialog : () => {
                this.OpenFileBrowserDialog ();
            },
            fitMeshToWindow : (meshInstanceId) => {
                this.FitMeshToWindow (meshInstanceId);
            },
            fitMeshesToWindow : (meshInstanceIdSet) => {
                this.FitMeshesToWindow (meshInstanceIdSet);
            },
            getMeshesForMaterial : (materialIndex) => {
                return GetMeshesForMaterial (this.viewer, materialIndex);
            },
            getMaterialsForMesh : (meshInstanceId) => {
                return GetMaterialsForMesh (this.viewer, this.model, meshInstanceId);
            },
            onMeshVisibilityChanged : () => {
                this.UpdateMeshesVisibility ();
            },
            onMeshSelectionChanged : () => {
                this.UpdateMeshesSelection ();
            },
            onSelectionCleared : () => {
                this.sidebar.AddObject3DProperties (this.model, this.model);
            },
            onMeshSelected : (meshInstanceId) => {
                let meshInstance = this.model.GetMeshInstance (meshInstanceId);
                this.sidebar.AddObject3DProperties (this.model, meshInstance);
            },
            onMaterialSelected : (materialIndex) => {
                this.sidebar.AddMaterialProperties (this.model.GetMaterial (materialIndex));
            },
            onResizeRequested : () => {
                this.layouter.Resize ();
            },
            onShowHidePanels : (show) => {
                ShowDomElement (this.parameters.navigatorSplitterDiv, show);
                CookieSetBoolVal ('ov_show_navigator', show);
            }
        });
    }

    UpdatePanelsVisibility ()
    {
        let showNavigator = CookieGetBoolVal ('ov_show_navigator', true);
        let showSidebar = CookieGetBoolVal ('ov_show_sidebar', true);
        this.navigator.ShowPanels (showNavigator);
        this.sidebar.ShowPanels (showSidebar);
    }

    CreateHeaderButton (icon, title, link)
    {
        let buttonLink = CreateDomElement ('a');
        buttonLink.setAttribute ('href', link);
        buttonLink.setAttribute ('target', '_blank');
        buttonLink.setAttribute ('rel', 'noopener noreferrer');
        InstallTooltip (buttonLink, title);
        AddSvgIconElement (buttonLink, icon, 'header_button');
        this.parameters.headerButtonsDiv.appendChild (buttonLink);
        return buttonLink;
    }
}
