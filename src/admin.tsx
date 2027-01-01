



function Admin( {onClose}: { onClose: () => void }) {
    
    return(
        <div className="admin">
            <button id="close-admin" onClick={onClose}>Back to public page</button>
            <h1>Admin Panel</h1>
            <h3>Manage your projects at your convinience</h3>
        </div>
    )
}
export default Admin